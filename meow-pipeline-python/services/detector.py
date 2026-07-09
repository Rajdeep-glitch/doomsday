"""
services/detector.py
---------------------
Orchestrates the full per-company detection pipeline:
  DNS → Website → ATS scrapers → Rule Engine → Confidence Engine → Decision Engine
Returns a list of DetectionResult objects ready for persistence.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

import dns.asyncresolver

from config.settings import Settings
from config.registries import ats_registry
from detectors import (
    DNSDetector, WebsiteDetector,
    RuleEngine, TechnologyRule,
    ConfidenceEngine, DecisionEngine,
)
from domain.context import PipelineContext
from domain.schemas import CompanyDomain, DetectionResult, RawJobPosting
from core.enums import SourceType
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService
    from services.persistence import PersistenceService

_log = get_logger("services.detector")


class DetectorService:
    """
    Runs the complete detection pipeline for one company.
    Pipeline stages:
      1. DNS scan (MX + TXT)
      2. Website scan (HTTP headers + HTML)
      3. ATS scraping (Greenhouse, Lever, Ashby, Workable, CareerPage)
      4. Job-text rule matching (keyword + regex)
      5. Confidence aggregation
      6. Decision (threshold + tier)
    """

    def __init__(
        self,
        fetcher: "FetcherService",
        persistence: "PersistenceService",
        settings: Settings,
        dns_resolver: dns.asyncresolver.Resolver,
    ) -> None:
        self._fetcher = fetcher
        self._persistence = persistence
        self._settings = settings
        self._dns_detector = DNSDetector(dns_resolver)
        self._website_detector = WebsiteDetector()
        self._confidence_engine = ConfidenceEngine()
        self._decision_engine = DecisionEngine()

    async def run(
        self, company: CompanyDomain, ctx: PipelineContext
    ) -> list[DetectionResult]:
        """Full detection run for one company. Returns all decisions above threshold."""
        domain = company.domain
        company_id = company.id or ""

        # Inject fetcher into context so WebsiteDetector can use it
        ctx._fetcher = self._fetcher  # type: ignore[attr-defined]

        all_results: list[DetectionResult] = []

        # ── 1. DNS Scan ────────────────────────────────────────
        if self._settings.enable_dns_scan:
            try:
                dns_hits = await self._dns_detector.detect(domain, ctx)
                for hit in dns_hits:
                    agg = self._confidence_engine.aggregate_direct(
                        hit["technology"], hit["category"],
                        hit["confidence"], hit.get("evidence", []),
                    )
                    decision = self._decision_engine.decide(agg, SourceType.DNS)
                    if decision:
                        all_results.append(decision)
                _log.info("dns_done", domain=domain, found=len(dns_hits))
            except Exception as exc:
                _log.warning("dns_scan_error", domain=domain, error=str(exc))

        # ── 2. Website Scan ────────────────────────────────────
        if self._settings.enable_website_scan:
            try:
                web_hits = await self._website_detector.detect(domain, ctx)
                for hit in web_hits:
                    agg = self._confidence_engine.aggregate_direct(
                        hit["technology"], hit["category"],
                        hit["confidence"], hit.get("evidence", []),
                    )
                    decision = self._decision_engine.decide(agg, SourceType.WEBSITE)
                    if decision:
                        all_results.append(decision)
                _log.info("website_done", domain=domain, found=len(web_hits))
            except Exception as exc:
                _log.warning("website_scan_error", domain=domain, error=str(exc))

        # ── 3. ATS Scraping ────────────────────────────────────
        all_job_posts: list[RawJobPosting] = []

        if self._settings.enable_ats_scraping:
            scrapers = ats_registry.all()
            import asyncio
            async def _safe_scrape(s):
                try:
                    return await s.scrape(domain, company.name)
                except Exception as exc:
                    _log.debug("ats_error", domain=domain, scraper=str(s), error=str(exc))
                    return []
            
            scraper_results = await asyncio.gather(*[_safe_scrape(s) for s in scrapers], return_exceptions=True)
            for res in scraper_results:
                if isinstance(res, list):
                    all_job_posts.extend(res)

        # ── 4. Persist new job posts, load all historical ─────
        if all_job_posts and company_id:
            await self._persistence.upsert_job_posts(company_id, all_job_posts)

        # Load ALL job posts for this company (including previously fetched)
        db_posts = []
        if company_id:
            db_posts = await self._persistence.get_all_job_posts(company_id)

        _log.info("jobs_total", domain=domain, new=len(all_job_posts), total=len(db_posts))

        # ── 5. Rule Engine + Confidence aggregation ────────────
        if db_posts:
            technologies = await self._persistence.load_technologies()
            rules = [
                TechnologyRule(
                    id=str(t.id),
                    name=t.name,
                    category=t.category or "Other",
                    keywords=list(t.keywords or []),
                    regexes=[],
                )
                for t in technologies
            ]
            rule_engine = RuleEngine(rules)

            # Collect all matches per technology
            from collections import defaultdict
            from detectors.rule_engine import RuleMatch
            tech_matches: dict[str, list[RuleMatch]] = defaultdict(list)

            for post in db_posts:
                matches = rule_engine.match(
                    raw_text=post.raw_text,
                    source_url=str(post.source_url),
                    job_title=str(post.title),
                    company_domain=domain,
                    company_name=company.name,
                )
                for match in matches:
                    tech_matches[match.technology].append(match)

            # ── 6. Decision ────────────────────────────────────
            for tech_name, matches in tech_matches.items():
                agg = self._confidence_engine.aggregate(matches)
                if agg:
                    decision = self._decision_engine.decide(agg, SourceType.JOB_TEXT)
                    if decision:
                        all_results.append(decision)

        _log.info(
            "detection_complete",
            domain=domain,
            total_detections=len(all_results),
        )
        return all_results
