"""
monitoring/metrics.py
---------------------
Global pipeline-run metrics aggregator — separate from the per-company
MetricsCollector in domain/context.py.

This module tracks system-wide counters across ALL company runs in one batch:
  - Total companies processed / succeeded / failed
  - Cumulative timing histograms
  - Peak memory and CPU snapshots

Usage
-----
    from monitoring.metrics import GlobalMetrics
    metrics = GlobalMetrics()
    metrics.record_run(company="example.com", elapsed_ms=1234, success=True)
    print(metrics.summary())
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

try:
    import psutil  # type: ignore[import]
    _PSUTIL = True
except ImportError:
    _PSUTIL = False


@dataclass
class RunRecord:
    company: str
    elapsed_ms: float
    success: bool
    detections: int
    job_posts: int
    failure_reason: str | None = None


@dataclass
class GlobalMetrics:
    """Aggregates counters for an entire pipeline batch run."""

    _batch_start: float = field(default_factory=time.perf_counter)
    _runs: list[RunRecord] = field(default_factory=list)

    # Cumulative counters
    total_companies: int = 0
    success_count: int = 0
    failure_count: int = 0
    total_detections: int = 0
    total_job_posts: int = 0
    total_http_requests: int = 0
    total_retries: int = 0
    peak_memory_mb: float = 0.0

    def record_run(
        self,
        company: str,
        elapsed_ms: float,
        success: bool,
        detections: int = 0,
        job_posts: int = 0,
        failure_reason: str | None = None,
    ) -> None:
        self._runs.append(RunRecord(company, elapsed_ms, success, detections, job_posts, failure_reason))
        self.total_companies += 1
        self.total_detections += detections
        self.total_job_posts += job_posts
        if success:
            self.success_count += 1
        else:
            self.failure_count += 1

        # Sample memory
        if _PSUTIL:
            try:
                mem_mb = psutil.Process().memory_info().rss / 1_048_576
                if mem_mb > self.peak_memory_mb:
                    self.peak_memory_mb = mem_mb
            except Exception:
                pass

    def summary(self) -> dict[str, Any]:
        elapsed_total_s = (time.perf_counter() - self._batch_start)
        avg_ms = (
            sum(r.elapsed_ms for r in self._runs) / len(self._runs)
            if self._runs else 0.0
        )
        return {
            "total_companies": self.total_companies,
            "success": self.success_count,
            "failed": self.failure_count,
            "success_rate_pct": round(
                100 * self.success_count / max(self.total_companies, 1), 1
            ),
            "total_detections": self.total_detections,
            "total_job_posts": self.total_job_posts,
            "total_http_requests": self.total_http_requests,
            "total_retries": self.total_retries,
            "avg_company_ms": round(avg_ms, 1),
            "batch_elapsed_s": round(elapsed_total_s, 2),
            "throughput_per_min": round(
                60 * self.total_companies / max(elapsed_total_s, 0.001), 1
            ),
            "peak_memory_mb": round(self.peak_memory_mb, 1),
            "failure_breakdown": self._failure_breakdown(),
        }

    def _failure_breakdown(self) -> dict[str, int]:
        breakdown: dict[str, int] = {}
        for r in self._runs:
            if not r.success and r.failure_reason:
                breakdown[r.failure_reason] = breakdown.get(r.failure_reason, 0) + 1
        return breakdown
