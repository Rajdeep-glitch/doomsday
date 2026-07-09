"""
scheduler/runner.py
--------------------
Pulls pending crawl_jobs from the database using SELECT ... FOR UPDATE SKIP LOCKED
to act as a reliable, horizontally scalable distributed queue.
Implements exponential backoff retries and graceful shutdown recovery.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import select, update

from domain.schemas import CompanyDomain, PipelineRunSummary
from monitoring.logger import get_logger
from monitoring.metrics import GlobalMetrics
from storage.models import Company, CrawlJob

if TYPE_CHECKING:
    from scheduler.coordinator import CompanyCoordinator
    from storage.client import AsyncSessionFactory

_log = get_logger("scheduler.runner")


class PipelineRunner:
    """
    Main scheduler loop.
    Fetches pending jobs atomically → runs them with bounded concurrency → updates status with backoff.
    """

    def __init__(
        self,
        coordinator: "CompanyCoordinator",
        session_factory: "AsyncSessionFactory",
        concurrency: int = 5,
    ) -> None:
        self._coordinator = coordinator
        self._factory = session_factory
        self._sem = asyncio.Semaphore(concurrency)
        self._concurrency = concurrency
        self._active_job_ids: set[str] = set()
        self._shutdown_requested = False

    async def reclaim_stuck_jobs(self, expiry_minutes: int = 15) -> int:
        """Find and reset jobs stuck in 'running' state for longer than expiry_minutes."""
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=expiry_minutes)
        async with self._factory() as session:
            async with session.begin():
                stmt = (
                    update(CrawlJob)
                    .where(CrawlJob.status == "running")
                    .where(CrawlJob.updated_at <= cutoff)
                    .values(
                        status="pending",
                        updated_at=datetime.now(timezone.utc),
                        last_error="Job reclaimed: stuck in running state",
                    )
                )
                res = await session.execute(stmt)
                count = res.rowcount
                if count > 0:
                    _log.info("reclaimed_stuck_jobs", count=count, cutoff=cutoff.isoformat())
                return count

    async def run_once(self) -> int:
        """Process all currently pending jobs with concurrent workers. Returns count processed."""
        if self._shutdown_requested:
            return 0

        # Fetch and lock up to concurrency * 2 jobs to keep the buffer warm
        jobs = await self._fetch_and_lock_jobs(limit=self._concurrency * 2)
        if not jobs:
            return 0

        _log.info("pipeline_start", pending=len(jobs))

        tasks = [self._process_job(job_id, company) for job_id, company in jobs]
        try:
            results = await asyncio.gather(*tasks, return_exceptions=True)
            processed = sum(1 for r in results if not isinstance(r, Exception))
        finally:
            # Revert any jobs that started but didn't finish due to unexpected cancellation
            if self._active_job_ids:
                await self._revert_active_jobs()

        _log.info("pipeline_complete", processed=processed, total=len(jobs))
        return processed

    async def _fetch_and_lock_jobs(self, limit: int) -> list[tuple[str, CompanyDomain]]:
        """
        Fetch pending jobs using SELECT ... FOR UPDATE SKIP LOCKED,
        mark them as 'running', increment attempts, and commit atomically.
        """
        async with self._factory() as session:
            async with session.begin():
                stmt = (
                    select(CrawlJob)
                    .where(CrawlJob.status == "pending")
                    .where(CrawlJob.scheduled_for <= datetime.now(timezone.utc))
                    .order_by(CrawlJob.scheduled_for)
                    .limit(limit)
                    .with_for_update(skip_locked=True)
                )
                result = await session.execute(stmt)
                jobs = result.scalars().all()
                if not jobs:
                    return []

                job_ids = [j.id for j in jobs]

                comp_stmt = (
                    select(CrawlJob, Company)
                    .join(Company, CrawlJob.company_id == Company.id)
                    .where(CrawlJob.id.in_(job_ids))
                )
                comp_result = await session.execute(comp_stmt)
                rows = comp_result.all()

                locked_jobs = []
                for job, company in rows:
                    job.status = "running"
                    job.attempts += 1
                    job.updated_at = datetime.now(timezone.utc)
                    self._active_job_ids.add(str(job.id))

                    locked_jobs.append((
                        str(job.id),
                        CompanyDomain(
                            id=str(company.id),
                            domain=str(company.domain),
                            name=company.name,
                            industry=company.industry,
                            employee_count=company.employee_count,
                            country=company.country,
                            country_source=company.country_source,
                            state=company.state,
                        )
                    ))
                return locked_jobs

    async def _process_job(self, job_id: str, company: CompanyDomain) -> None:
        async with self._sem:
            if self._shutdown_requested:
                # If shutdown was requested, yield the job back immediately
                await self._update_status(job_id, "pending", last_error="Shutdown requested")
                self._active_job_ids.discard(job_id)
                return

            try:
                summary = await self._coordinator.run(company, job_id)
                if summary.success:
                    status = "done"
                    error = None
                else:
                    status, error = await self._handle_job_failure(job_id, error_msg=summary.final_state)
            except Exception as exc:
                _log.error("job_error", job_id=job_id, domain=company.domain, error=str(exc))
                status, error = await self._handle_job_failure(job_id, error_msg=str(exc))

            if status != "pending":
                await self._update_status(job_id, status, last_error=error)
            
            self._active_job_ids.discard(job_id)

    async def _handle_job_failure(self, job_id: str, error_msg: str | None = None) -> tuple[str, str]:
        """
        Calculates retry backoff or moves job to failed (DLQ) if attempts exceeded.
        """
        async with self._factory() as session:
            async with session.begin():
                result = await session.execute(
                    select(CrawlJob).where(CrawlJob.id == job_id)
                )
                job = result.scalar_one_or_none()
                if not job:
                    return "failed", error_msg or "Job not found"

                from core.constants import MAX_JOB_ATTEMPTS
                if job.attempts >= MAX_JOB_ATTEMPTS:
                    job.status = "failed"
                    job.failure_reason = "max_attempts_exceeded"
                    job.updated_at = datetime.now(timezone.utc)
                    _log.warn("job_failed_permanently", job_id=job_id, attempts=job.attempts)
                    return "failed", error_msg or "Max attempts exceeded"
                else:
                    delay_minutes = 2 ** job.attempts
                    job.status = "pending"
                    job.scheduled_for = datetime.now(timezone.utc) + timedelta(minutes=delay_minutes)
                    job.failure_reason = "transient_failure"
                    job.updated_at = datetime.now(timezone.utc)
                    _log.info("job_rescheduled", job_id=job_id, attempts=job.attempts, delay_minutes=delay_minutes)
                    return "pending", error_msg or f"Transient error, rescheduled in {delay_minutes}m"

    async def _update_status(
        self,
        job_id: str,
        status: str,
        last_error: str | None = None,
    ) -> None:
        async with self._factory() as session:
            async with session.begin():
                values: dict = {
                    "status": status,
                    "updated_at": datetime.now(timezone.utc),
                }
                if last_error is not None:
                    values["last_error"] = last_error
                await session.execute(
                    update(CrawlJob).where(CrawlJob.id == job_id).values(**values)
                )

    async def _revert_active_jobs(self) -> None:
        """Revert all active jobs back to pending on runner shutdown or crash."""
        if not self._active_job_ids:
            return
        _log.info("reverting_active_jobs_on_shutdown", count=len(self._active_job_ids))
        async with self._factory() as session:
            async with session.begin():
                await session.execute(
                    update(CrawlJob)
                    .where(CrawlJob.id.in_(list(self._active_job_ids)))
                    .values(
                        status="pending",
                        updated_at=datetime.now(timezone.utc),
                        last_error="Runner interrupted/shutdown",
                    )
                )
        self._active_job_ids.clear()

    def trigger_shutdown(self) -> None:
        """Signal that the runner should stop processing and shutdown gracefully."""
        self._shutdown_requested = True
        _log.info("shutdown_flag_set")
