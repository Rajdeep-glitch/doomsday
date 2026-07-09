"""
domain/context.py
-----------------
PipelineContext — the single object passed through every pipeline stage.
Carries all shared state: job info, settings, logger, metrics, and flags.

Dependency rule: imports only from core/ and domain/. Never from services/.
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from config.settings import Settings
    from domain.schemas import CompanyDomain


# ── Metrics Collector ──────────────────────────────────────────────────────────

@dataclass
class MetricsCollector:
    """
    In-memory per-run metrics aggregator.

    Counters are incremented by each pipeline stage as it executes.
    At the end of a run, emit_summary() produces a structured log record.
    """
    # Fetch metrics
    http_requests: int = 0
    http_errors: int = 0
    http_bytes_total: int = 0

    # DNS metrics
    dns_lookups: int = 0
    dns_errors: int = 0

    # Robots
    robots_checks: int = 0
    robots_blocked: int = 0

    # Retries
    retries_total: int = 0
    circuit_breaker_trips: int = 0

    # Parse metrics
    pages_parsed: int = 0
    parse_errors: int = 0

    # Job scraping
    job_posts_scraped: int = 0
    job_posts_deduped: int = 0

    # Detection
    technologies_detected: int = 0
    evidence_items_collected: int = 0

    # Enrichment
    registry_matches: int = 0
    rdap_queries: int = 0
    geo_lookups: int = 0

    # Timing
    _stage_timings: dict[str, float] = field(default_factory=dict)
    _stage_starts: dict[str, float] = field(default_factory=dict)

    def start_stage(self, stage: str) -> None:
        self._stage_starts[stage] = time.perf_counter()

    def end_stage(self, stage: str) -> float:
        start = self._stage_starts.pop(stage, time.perf_counter())
        elapsed = (time.perf_counter() - start) * 1000  # ms
        self._stage_timings[stage] = elapsed
        return elapsed

    def as_dict(self) -> dict[str, Any]:
        return {
            "http_requests": self.http_requests,
            "http_errors": self.http_errors,
            "dns_lookups": self.dns_lookups,
            "retries_total": self.retries_total,
            "circuit_breaker_trips": self.circuit_breaker_trips,
            "job_posts_scraped": self.job_posts_scraped,
            "job_posts_deduped": self.job_posts_deduped,
            "technologies_detected": self.technologies_detected,
            "evidence_items_collected": self.evidence_items_collected,
            "registry_matches": self.registry_matches,
            "stage_timings_ms": self._stage_timings,
        }


# ── Pipeline Context ───────────────────────────────────────────────────────────

@dataclass
class PipelineContext:
    """
    Immutable context container passed through every pipeline stage.

    Every log call, metric increment, and feature flag check routes through
    this object — eliminating hidden globals and simplifying tracing.

    Usage
    -----
        ctx = PipelineContext.create(company=company_domain, settings=settings)
        ctx.metrics.http_requests += 1
        ctx.log.info("fetched", url=url, elapsed_ms=elapsed)
    """
    job_id: str
    request_id: str
    company: "CompanyDomain"
    settings: "Settings"
    metrics: MetricsCollector
    start_time: float = field(default_factory=time.perf_counter)

    # Bound structlog logger — injected by the orchestrator
    log: Any = field(default=None, repr=False)

    @classmethod
    def create(
        cls,
        company: "CompanyDomain",
        settings: "Settings",
        job_id: str | None = None,
        log: Any = None,
    ) -> "PipelineContext":
        return cls(
            job_id=job_id or str(uuid.uuid4()),
            request_id=str(uuid.uuid4()),
            company=company,
            settings=settings,
            metrics=MetricsCollector(),
            log=log,
        )

    @property
    def domain(self) -> str:
        return self.company.domain

    @property
    def elapsed_ms(self) -> float:
        return (time.perf_counter() - self.start_time) * 1000

    # ── Feature flag shortcuts ─────────────────────────────────────────────────
    @property
    def dns_enabled(self) -> bool:
        return self.settings.enable_dns_scan

    @property
    def website_enabled(self) -> bool:
        return self.settings.enable_website_scan

    @property
    def ats_enabled(self) -> bool:
        return self.settings.enable_ats_scraping

    @property
    def registry_enabled(self) -> bool:
        return self.settings.enable_registry_lookup

    @property
    def rdap_enabled(self) -> bool:
        return self.settings.enable_rdap

    @property
    def ip_geo_enabled(self) -> bool:
        return self.settings.enable_ip_geo
