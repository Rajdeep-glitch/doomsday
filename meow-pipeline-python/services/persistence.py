"""
services/persistence.py
------------------------
Writes DetectionResult, job posts, and company data to PostgreSQL.
All writes are delegated to the PostgresDriver for thread-safe and transaction-safe operations.
Handles deduplication, corroboration merging, and technology lookup/insert.
"""
from __future__ import annotations

import hashlib
from typing import TYPE_CHECKING, Any

from sqlalchemy import select
from core.interfaces import BaseStorageDriver
from domain.schemas import CompanyDomain, DetectionResult, RawJobPosting
from monitoring.logger import get_logger
from storage.models import Company, Detection, JobPost, Technology
from storage.postgres import PostgresDriver

if TYPE_CHECKING:
    from storage.client import AsyncSessionFactory

_log = get_logger("services.persistence")


def _dedupe_hash(company_id: str, title: str, raw_text: str) -> str:
    key = f"{company_id}:{title.lower().strip()}:{raw_text[:200].lower().strip()}"
    return hashlib.sha256(key.encode()).hexdigest()


class PersistenceService:
    """Handles all DB writes for a single pipeline run by delegating to storage drivers."""

    def __init__(self, session_factory: "AsyncSessionFactory", driver: BaseStorageDriver | None = None) -> None:
        self._factory = session_factory
        self._driver = driver or PostgresDriver()

    async def upsert_company(self, company: CompanyDomain) -> str:
        """Insert or update a company record atomically. Returns the DB UUID."""
        data = {
            "id": company.id,
            "domain": company.domain,
            "name": company.name,
            "industry": company.industry,
            "employee_count": company.employee_count,
            "country": company.country,
            "country_source": company.country_source,
            "state": company.state,
        }
        if not data["id"]:
            del data["id"]
        return await self._driver.upsert_company(data)

    async def get_or_insert_technology(self, name: str, category: str) -> str:
        """Return technology UUID, inserting atomically if not present."""
        return await self._driver.get_or_insert_technology(name, category)

    async def upsert_detection(self, company_id: str, detection: DetectionResult) -> None:
        """Insert a detection or merge with existing atomically."""
        await self.upsert_detections_batch(company_id, [detection])

    async def upsert_detections_batch(self, company_id: str, detections: list[DetectionResult]) -> None:
        """Insert/merge multiple detections in a single database transaction to prevent pool starvation."""
        if not detections:
            return

        from sqlalchemy.dialects.postgresql import insert as pg_insert, JSONB
        from sqlalchemy import func

        async with self._factory() as session:
            async with session.begin():
                for detection in detections:
                    # 1. Resolve or insert technology
                    result = await session.execute(
                        select(Technology.id).where(Technology.name == detection.technology_name)
                    )
                    tech_id = result.scalar_one_or_none()
                    if not tech_id:
                        new_tech = Technology(name=detection.technology_name, category=detection.category)
                        session.add(new_tech)
                        await session.flush()
                        tech_id = new_tech.id

                    # 2. Prepare evidence and upsert detection record
                    evidence_list = [
                        {
                            "source": e.source,
                            "url": e.url,
                            "snippet": e.snippet,
                            "date": e.date.isoformat(),
                        }
                        for e in detection.evidence
                    ]

                    source_type_val = (
                        detection.source_type.value
                        if hasattr(detection.source_type, "value")
                        else str(detection.source_type)
                    )

                    stmt = (
                        pg_insert(Detection)
                        .values(
                            company_id=company_id,
                            technology_id=str(tech_id),
                            confidence=detection.confidence,
                            evidence=evidence_list,
                            source_type=source_type_val,
                            corroborated_sources=detection.corroborated_sources,
                        )
                        .on_conflict_do_update(
                            index_elements=["company_id", "technology_id"],
                            set_={
                                "confidence": func.greatest(Detection.confidence, detection.confidence),
                                "corroborated_sources": Detection.corroborated_sources + 1,
                                "detected_at": func.now(),
                                "evidence": func.coalesce(Detection.evidence, func.cast("[]", JSONB)).op("||")(
                                    evidence_list
                                ),
                            }
                        )
                    )
                    await session.execute(stmt)

    async def upsert_job_posts(
        self, company_id: str, posts: list[RawJobPosting]
    ) -> list[RawJobPosting]:
        """Insert job posts in a single atomic batch, skipping duplicates. Returns newly inserted posts."""
        if not posts:
            return []

        posts_data = []
        for post in posts:
            h = _dedupe_hash(company_id, post.title, post.raw_text)
            posts_data.append({
                "company_id": company_id,
                "source_url": post.source_url,
                "source_type": post.source_type or "job_board",
                "title": post.title,
                "raw_text": post.raw_text,
                "posted_at": post.posted_at,
                "dedupe_hash": h,
            })

        inserted_hashes = await self._driver.insert_job_posts_batch(posts_data)

        # Match back to identify which posts were actually inserted
        inserted_posts: list[RawJobPosting] = []
        for post in posts:
            h = _dedupe_hash(company_id, post.title, post.raw_text)
            if h in inserted_hashes:
                inserted_posts.append(post)
        return inserted_posts

    async def get_all_job_posts(self, company_id: str) -> list[JobPost]:
        """Fetch all job posts for a company."""
        async with self._factory() as session:
            result = await session.execute(
                select(JobPost).where(JobPost.company_id == company_id)
            )
            return list(result.scalars().all())

    async def load_technologies(self) -> list[Technology]:
        """Load all technologies from DB."""
        async with self._factory() as session:
            result = await session.execute(select(Technology))
            return list(result.scalars().all())
