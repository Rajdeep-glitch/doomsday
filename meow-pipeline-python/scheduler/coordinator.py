"""
scheduler/coordinator.py
-------------------------
Per-company pipeline coordinator.
Runs enrichment + detection for a single company as one atomic operation.
Wraps everything in a PipelineContext and handles state transitions.
"""
from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

from config.settings import Settings
from core.enums import CrawlState
from domain.context import PipelineContext
from domain.schemas import CompanyDomain, PipelineRunSummary
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.detector import DetectorService
    from services.enrichment import EnrichmentService
    from services.persistence import PersistenceService

_log = get_logger("scheduler.coordinator")

PER_COMPANY_TIMEOUT = 90  # seconds


class CompanyCoordinator:
    """
    Runs the full pipeline for a single company.
    Coordinates: enrichment → detection → persistence → status update.
    """

    def __init__(
        self,
        enrichment: "EnrichmentService",
        detector: "DetectorService",
        persistence: "PersistenceService",
        settings: Settings | None = None,
    ) -> None:
        self._enrichment = enrichment
        self._detector = detector
        self._persistence = persistence
        self._settings = settings or Settings()

    async def run(self, company: CompanyDomain, job_id: str) -> PipelineRunSummary:
        import time
        start = time.monotonic()
        ctx = PipelineContext.create(
            company=company,
            settings=self._settings,
            job_id=job_id,
        )

        try:
            async with asyncio.timeout(self._settings.per_company_timeout_s):
                # 1. Enrich company (country + name)
                company = await self._enrichment.enrich(company)

                # 2. Update company in DB with enriched data
                await self._persistence.upsert_company(company)

                # 3. Run detection pipeline
                detections = await self._detector.run(company, ctx)

                # 4. Persist detections concurrently in a single transaction
                if detections:
                    await self._persistence.upsert_detections_batch(company.id or "", detections)

                elapsed = (time.monotonic() - start) * 1000
                _log.info(
                    "company_done",
                    domain=company.domain,
                    detections=len(detections),
                    elapsed_ms=round(elapsed),
                )
                return PipelineRunSummary(
                    company_domain=company.domain,
                    job_id=job_id,
                    success=True,
                    detections_count=len(detections),
                    elapsed_ms=elapsed,
                    final_state=CrawlState.DONE.value,
                )

        except TimeoutError:
            elapsed = (time.monotonic() - start) * 1000
            _log.error("company_timeout", domain=company.domain)
            return PipelineRunSummary(
                company_domain=company.domain,
                job_id=job_id,
                success=False,
                elapsed_ms=elapsed,
                final_state=CrawlState.FAILED.value,
            )
        except Exception as exc:
            elapsed = (time.monotonic() - start) * 1000
            _log.error("company_error", domain=company.domain, error=str(exc))
            return PipelineRunSummary(
                company_domain=company.domain,
                job_id=job_id,
                success=False,
                elapsed_ms=elapsed,
                final_state=CrawlState.FAILED.value,
            )
