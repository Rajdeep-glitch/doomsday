"""
run.py
------
Main entrypoint for the Meow Python pipeline.

Usage:
    py -3 run.py               # process all pending jobs once
    py -3 run.py --watch       # poll every 60s
    py -3 run.py --discover    # run YC discovery then process

Architecture:
    ResourceManager (HTTP + DNS + DB)
        └── FetcherService
        └── EnrichmentService
        └── DetectorService
              └── DNSDetector
              └── WebsiteDetector
              └── ATS scrapers (via registry)
              └── RuleEngine → ConfidenceEngine → DecisionEngine
        └── PersistenceService
    PipelineRunner
        └── CompanyCoordinator (per-company)
"""
from __future__ import annotations

import argparse
import asyncio
import sys

from config.settings import Settings
from config.registries import (
    ats_registry, detector_registry, discovery_registry,
)
from monitoring.logger import get_logger, configure_logging
from services.resource import ResourceManager
from services.fetcher import FetcherService
from services.enrichment import EnrichmentService
from services.detector import DetectorService
from services.persistence import PersistenceService
from detectors.ats import (
    GreenhouseScraper, LeverScraper, AshbyScraper,
    WorkableScraper, CareerPageScraper, WorkdayScraper,
    TeamtailorScraper, PersonioScraper, BambooHRScraper,
    SmartRecruitersScraper, RecruiteeScraper, JobviteScraper,
    IcimsScraper, SuccessFactorsScraper, OracleRecruitingScraper,
)
from parsers.robots import RobotsParser
from storage.client import get_session_factory
from scheduler.coordinator import CompanyCoordinator
from scheduler.runner import PipelineRunner

_log = get_logger("run")


def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Meow Pipeline — technology detection engine"
    )
    parser.add_argument(
        "--watch", action="store_true",
        help="Keep polling for new jobs every 60s",
    )
    parser.add_argument(
        "--discover", action="store_true",
        help="Run YCombinator discovery before processing",
    )
    parser.add_argument(
        "--domain", type=str, default=None,
        help="Process a single domain (queues it and runs immediately)",
    )
    parser.add_argument(
        "--concurrency", type=int, default=None,
        help="Override pipeline concurrency from settings",
    )
    return parser


async def _discover_and_queue(
    session_factory: "AsyncSessionFactory",
    fetcher: FetcherService,
    resolver: Any = None,
) -> int:
    """Run YCombinator and MCA India discovery and queue new companies."""
    from discovery import YCombinatorDiscovery, MCAIndiaDiscovery
    from sqlalchemy import select
    from sqlalchemy.dialects.postgresql import insert
    from storage.models import Company, CrawlJob

    yc = YCombinatorDiscovery(fetcher)
    mca = MCAIndiaDiscovery(fetcher, resolver)
    
    # Run discoveries concurrently
    res_list = await asyncio.gather(
        yc.discover(batch_size=100),
        mca.discover(batch_size=20),
        return_exceptions=True
    )
    
    companies = []
    for res in res_list:
        if isinstance(res, list):
            companies.extend(res)
        else:
            _log.error("discovery_failed", error=str(res))
            
    queued = 0

    async with session_factory() as session:
        async with session.begin():
            for c in companies:
                # Upsert company
                stmt = insert(Company).values(
                    domain=c.domain,
                    name=c.name,
                    country=c.country,
                ).on_conflict_do_nothing(index_elements=["domain"])
                await session.execute(stmt)

                # Find the company id
                result = await session.execute(
                    select(Company).where(Company.domain == c.domain)
                )
                company = result.scalar_one_or_none()
                if not company:
                    continue

                # Queue if no existing pending/running job
                existing = await session.execute(
                    select(CrawlJob).where(
                        CrawlJob.company_id == company.id,
                        CrawlJob.status.in_(["pending", "running"]),
                    )
                )
                if not existing.scalar_one_or_none():
                    session.add(CrawlJob(
                        company_id=company.id,
                        status="pending",
                    ))
                    queued += 1

    _log.info("discovery_complete", discovered=len(companies), queued=queued)
    return queued


async def _queue_single_domain(domain: str, session_factory: "AsyncSessionFactory") -> None:
    """Queue a single domain for crawling."""
    from sqlalchemy.dialects.postgresql import insert
    from sqlalchemy import select
    from storage.models import Company, CrawlJob

    async with session_factory() as session:
        async with session.begin():
            stmt = insert(Company).values(domain=domain).on_conflict_do_nothing(
                index_elements=["domain"]
            )
            await session.execute(stmt)
            result = await session.execute(
                select(Company).where(Company.domain == domain)
            )
            company = result.scalar_one()
            session.add(CrawlJob(company_id=company.id, status="pending"))

    _log.info("domain_queued", domain=domain)


async def main() -> None:
    args = _build_arg_parser().parse_args()
    settings = Settings()
    configure_logging(log_level=settings.log_level, log_format=settings.log_format)

    _log.info(
        "pipeline_starting",
        concurrency=args.concurrency or settings.pipeline_concurrency,
        watch=args.watch,
    )

    async with ResourceManager(settings) as rm:
        # ── Build services ─────────────────────────────────────
        session_factory = get_session_factory(rm.engine)
        robots = RobotsParser(rm)  # type: ignore[arg-type]
        fetcher = FetcherService(rm, settings, robots)
        persistence = PersistenceService(session_factory)
        enrichment = EnrichmentService(fetcher, settings)
        detector = DetectorService(fetcher, persistence, settings, rm.resolver)
        coordinator = CompanyCoordinator(enrichment, detector, persistence, settings)

        # ── Register ATS scrapers ──────────────────────────────
        # Register ATS scrapers (clear first to allow re-runs / --watch)
        from config.registries import ats_registry as _reg
        _reg._plugins.clear()
        if settings.enable_ats_scraping:
            ats_registry.register("greenhouse",  GreenhouseScraper(fetcher))
            ats_registry.register("lever",       LeverScraper(fetcher))
            ats_registry.register("ashby",       AshbyScraper(fetcher))
            ats_registry.register("workable",    WorkableScraper(fetcher))
            ats_registry.register("workday",     WorkdayScraper(fetcher))
            ats_registry.register("teamtailor",  TeamtailorScraper(fetcher))
            ats_registry.register("personio",    PersonioScraper(fetcher))
            ats_registry.register("bamboohr",    BambooHRScraper(fetcher))
            ats_registry.register("smartrecruiters", SmartRecruitersScraper(fetcher))
            ats_registry.register("recruitee",   RecruiteeScraper(fetcher))
            ats_registry.register("jobvite",     JobviteScraper(fetcher))
            ats_registry.register("icims",       IcimsScraper(fetcher))
            ats_registry.register("successfactors", SuccessFactorsScraper(fetcher))
            ats_registry.register("oracle",      OracleRecruitingScraper(fetcher))
        if settings.enable_career_page:
            ats_registry.register("career_page", CareerPageScraper(fetcher))

        # ── Single-domain mode ─────────────────────────────────
        if args.domain:
            await _queue_single_domain(args.domain, session_factory)

        # ── Discovery mode ─────────────────────────────────────
        if args.discover:
            queued = await _discover_and_queue(session_factory, fetcher, rm.resolver)
            _log.info("queued_from_discovery", count=queued)

        # ── Run pipeline ───────────────────────────────────────
        runner = PipelineRunner(
            coordinator, session_factory,
            concurrency=args.concurrency or settings.pipeline_concurrency,
        )

        # Reclaim any stuck jobs from previous aborted/crashed runs
        await runner.reclaim_stuck_jobs()

        try:
            if args.watch:
                _log.info("watch_mode_start")
                while not runner._shutdown_requested:
                    processed = await runner.run_once()
                    if processed == 0:
                        _log.info("no_pending_jobs_sleeping", seconds=60)
                    for _ in range(60):
                        if runner._shutdown_requested:
                            break
                        await asyncio.sleep(1)
            else:
                processed = await runner.run_once()
                _log.info("run_complete", processed=processed)
        except (asyncio.CancelledError, KeyboardInterrupt):
            _log.info("pipeline_interrupted_triggering_shutdown")
            runner.trigger_shutdown()
        finally:
            if runner._active_job_ids:
                await runner._revert_active_jobs()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[meow-pipeline] Interrupted. Goodbye.")
        sys.exit(0)
