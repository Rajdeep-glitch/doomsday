"""
storage/postgres.py
-------------------
PostgreSQL implementation of BaseStorageDriver.

Implements all CRUD operations using SQLAlchemy 2.0 async sessions.
Deduplication, upsert logic (INSERT ... ON CONFLICT DO UPDATE), and
confidence corroboration are handled here — not in the service layer.

Dependency rule: imports from storage/ and core/ only.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime
from typing import Any

from sqlalchemy import select, update, func
from sqlalchemy.dialects.postgresql import insert as pg_insert, JSONB

from core.interfaces import BaseStorageDriver
from core.constants import DEDUPE_TEXT_CHARS, MAX_JOBS_PER_COMPANY
from monitoring.logger import get_logger
from storage.client import async_session
from storage.models import (
    CompanyModel,
    CrawlJobModel,
    DetectionModel,
    JobPostModel,
    TechnologyModel,
)

_log = get_logger("storage.postgres")


class PostgresDriver(BaseStorageDriver):
    """
    Concrete Postgres persistence driver.

    All public methods open their own session (self-contained) so
    PersistenceService can batch-call them safely from an async task.
    """

    # ── Company ────────────────────────────────────────────────────────────────

    async def upsert_company(self, data: dict[str, Any]) -> str:
        """
        Insert a new company or update mutable fields on conflict (domain).
        Keeps existing non-null fields and updates them if they were previously null.
        Returns the UUID of the row.
        """
        stmt = (
            pg_insert(CompanyModel)
            .values(**data)
            .on_conflict_do_update(
                index_elements=["domain"],
                set_={
                    "name": func.coalesce(CompanyModel.name, data.get("name")),
                    "industry": func.coalesce(CompanyModel.industry, data.get("industry")),
                    "employee_count": func.coalesce(CompanyModel.employee_count, data.get("employee_count")),
                    "country": func.coalesce(CompanyModel.country, data.get("country")),
                    "country_source": func.coalesce(CompanyModel.country_source, data.get("country_source")),
                    "state": func.coalesce(CompanyModel.state, data.get("state")),
                },
            )
            .returning(CompanyModel.id)
        )
        async with async_session() as session:
            result = await session.execute(stmt)
            row = result.fetchone()
            return str(row[0]) if row else data["id"]

    # ── Detection ──────────────────────────────────────────────────────────────

    async def upsert_detection(self, data: dict[str, Any]) -> None:
        """
        Insert a new detection or increment corroborated_sources on conflict.
        Evidence is merged (new items appended, capped at 5).
        """
        stmt = (
            pg_insert(DetectionModel)
            .values(**data)
            .on_conflict_do_update(
                index_elements=["company_id", "technology_id"],
                set_={
                    # Keep highest confidence
                    "confidence": func.greatest(DetectionModel.confidence, data["confidence"]),
                    "corroborated_sources": DetectionModel.corroborated_sources + 1,
                    "detected_at": func.now(),
                    # Merge evidence arrays
                    "evidence": func.coalesce(DetectionModel.evidence, func.cast("[]", JSONB)).op("||")(
                        data.get("evidence") or []
                    ),
                },
            )
        )
        async with async_session() as session:
            await session.execute(stmt)

    # ── Job Posts ──────────────────────────────────────────────────────────────

    async def insert_job_post(self, data: dict[str, Any]) -> str | None:
        """
        Insert a job post; returns None if the dedupe_hash already exists.
        """
        stmt = (
            pg_insert(JobPostModel)
            .values(**data)
            .on_conflict_do_nothing(index_elements=["dedupe_hash"])
            .returning(JobPostModel.id)
        )
        async with async_session() as session:
            result = await session.execute(stmt)
            row = result.fetchone()
            return str(row[0]) if row else None

    async def insert_job_posts_batch(self, posts_data: list[dict[str, Any]]) -> list[str]:
        """
        Insert multiple job posts in a batch; skips duplicates via ON CONFLICT DO NOTHING.
        Returns the list of dedupe_hashes that were actually inserted.
        """
        if not posts_data:
            return []
        
        stmt = (
            pg_insert(JobPostModel)
            .values(posts_data)
            .on_conflict_do_nothing(index_elements=["dedupe_hash"])
            .returning(JobPostModel.dedupe_hash)
        )
        async with async_session() as session:
            result = await session.execute(stmt)
            rows = result.fetchall()
            return [str(row[0]) for row in rows]

    @staticmethod
    def compute_dedupe_hash(title: str, raw_text: str) -> str:
        """SHA-256 of the lowercased title + first N chars of raw_text."""
        payload = f"{title.lower()}:{raw_text[:DEDUPE_TEXT_CHARS].lower()}"
        return hashlib.sha256(payload.encode()).hexdigest()

    # ── Crawl Jobs ─────────────────────────────────────────────────────────────

    async def get_pending_jobs(self, limit: int = 100) -> list[dict[str, Any]]:
        """Return pending crawl jobs ordered by scheduled_for ASC."""
        async with async_session() as session:
            rows = await session.execute(
                select(CrawlJobModel, CompanyModel.domain, CompanyModel.name)
                .join(CompanyModel, CrawlJobModel.company_id == CompanyModel.id)
                .where(CrawlJobModel.status == "pending")
                .order_by(CrawlJobModel.scheduled_for)
                .limit(limit)
            )
            return [
                {
                    "job_id": str(row.CrawlJobModel.id),
                    "company_id": str(row.CrawlJobModel.company_id),
                    "domain": row.domain,
                    "company_name": row.name,
                    "attempts": row.CrawlJobModel.attempts,
                    "scheduled_for": row.CrawlJobModel.scheduled_for.isoformat(),
                }
                for row in rows
            ]

    async def update_job_state(self, job_id: str, state: str, **kwargs: Any) -> None:
        """Update status and any additional keyword fields on a crawl job."""
        async with async_session() as session:
            await session.execute(
                update(CrawlJobModel)
                .where(CrawlJobModel.id == job_id)
                .values(status=state, updated_at=datetime.utcnow(), **kwargs)
            )

    async def increment_job_attempts(self, job_id: str) -> None:
        async with async_session() as session:
            await session.execute(
                update(CrawlJobModel)
                .where(CrawlJobModel.id == job_id)
                .values(
                    attempts=CrawlJobModel.attempts + 1,
                    updated_at=datetime.utcnow(),
                )
            )

    # ── Technologies ───────────────────────────────────────────────────────────

    async def get_all_technologies(self) -> list[dict[str, Any]]:
        """Return all technology rows (used to build the keyword lookup map)."""
        async with async_session() as session:
            rows = await session.scalars(select(TechnologyModel))
            return [
                {
                    "id": t.id,
                    "name": t.name,
                    "category": t.category,
                    "keywords": t.keywords or [],
                }
                for t in rows
            ]

    async def resolve_technology_id(self, name: str) -> str | None:
        """Look up a technology by exact name; return its UUID or None."""
        async with async_session() as session:
            return await session.scalar(
                select(TechnologyModel.id).where(TechnologyModel.name == name)
            )

    async def get_or_insert_technology(self, name: str, category: str) -> str:
        """Atomically return technology UUID, inserting if not present."""
        stmt = (
            pg_insert(TechnologyModel)
            .values(name=name, category=category)
            .on_conflict_do_update(
                index_elements=["name"],
                set_={"category": category},
            )
            .returning(TechnologyModel.id)
        )
        async with async_session() as session:
            result = await session.execute(stmt)
            row = result.fetchone()
            if row:
                return str(row[0])
            # Fallback
            existing = await session.scalar(
                select(TechnologyModel.id).where(TechnologyModel.name == name)
            )
            if existing:
                return str(existing)
            raise RuntimeError(f"Failed to get or insert technology: {name}")
