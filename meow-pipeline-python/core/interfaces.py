"""
core/interfaces.py
------------------
Abstract base interfaces that every pluggable component must implement.
No imports from services/, storage/, adapters/, or any infrastructure layer.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from domain.context import PipelineContext
    from domain.schemas import (
        FetchResult,
        ParseResult,
        DetectionResult,
        EnrichmentResult,
        DiscoveredCompany,
    )


# ── Pipeline Node ──────────────────────────────────────────────────────────────
class PipelineNode(ABC):
    """
    Graph-based pipeline building block.

    Every stage (fetch, parse, detect, enrich, persist) implements this
    interface so the orchestrator can chain them without knowing their internals.
    """

    @abstractmethod
    async def execute(self, ctx: "PipelineContext") -> Any:
        """Execute this stage, updating ctx.metrics as appropriate."""
        ...

    @property
    def name(self) -> str:
        return self.__class__.__name__


# ── HTTP Fetcher ───────────────────────────────────────────────────────────────
class BaseFetcher(ABC):
    @abstractmethod
    async def fetch(self, url: str, **kwargs: Any) -> "FetchResult":
        ...


# ── Parser ─────────────────────────────────────────────────────────────────────
class BaseParser(ABC):
    @abstractmethod
    async def parse(self, result: "FetchResult") -> "ParseResult":
        ...


# ── Direct Detector (DNS / Website) ───────────────────────────────────────────
class BaseDirectDetector(ABC):
    """
    Inspects infrastructure signals (DNS, HTTP headers, meta tags) and
    returns a list of raw evidence items.
    """

    @abstractmethod
    async def detect(self, domain: str, ctx: "PipelineContext") -> list[dict[str, Any]]:
        ...


# ── ATS / Career-page Scraper ─────────────────────────────────────────────────
class BaseATSScraper(ABC):
    """
    Fetches job listings from a specific ATS platform and returns normalized
    raw text records.
    """

    @property
    @abstractmethod
    def source_type(self) -> str:
        """Unique ATS name, e.g. 'greenhouse', 'lever'."""
        ...

    @abstractmethod
    async def scrape(
        self, domain: str, company_name: str | None, ctx: "PipelineContext"
    ) -> list[dict[str, Any]]:
        """Return list of {title, raw_text, source_url, posted_at} dicts."""
        ...


# ── Enrichment Adapter ─────────────────────────────────────────────────────────
class BaseAdapter(ABC):
    """Thin wrapper around a single external registry or geolocation API."""

    @abstractmethod
    async def lookup(self, company_name: str) -> "EnrichmentResult | None":
        ...

    @abstractmethod
    async def health(self) -> bool:
        """Return True if the external service is reachable."""
        ...


# ── Discovery Source ───────────────────────────────────────────────────────────
class BaseDiscoverySource(ABC):
    """
    Pulls a batch of company domain candidates from one external source
    (YC, Product Hunt, national registry, etc.).
    """

    @property
    @abstractmethod
    def source_name(self) -> str:
        ...

    @abstractmethod
    async def discover(self) -> list["DiscoveredCompany"]:
        ...


# ── Storage Driver ─────────────────────────────────────────────────────────────
class BaseStorageDriver(ABC):
    """
    Decouples the persistence service from any specific database engine.
    Implement for Postgres, SQLite, DuckDB, etc.
    """

    @abstractmethod
    async def upsert_company(self, data: dict[str, Any]) -> str:
        """Return the company UUID."""
        ...

    @abstractmethod
    async def upsert_detection(self, data: dict[str, Any]) -> None:
        ...

    @abstractmethod
    async def insert_job_post(self, data: dict[str, Any]) -> str | None:
        """Return the inserted UUID or None if deduped."""
        ...

    @abstractmethod
    async def get_pending_jobs(self, limit: int = 100) -> list[dict[str, Any]]:
        ...

    @abstractmethod
    async def update_job_state(self, job_id: str, state: str, **kwargs: Any) -> None:
        ...

    @abstractmethod
    async def get_all_technologies(self) -> list[dict[str, Any]]:
        ...

    @abstractmethod
    async def get_or_insert_technology(self, name: str, category: str) -> str:
        ...


# ── Health-check interface ─────────────────────────────────────────────────────
class HealthCheckable(ABC):
    """Any service that can be probed for readiness / liveness."""

    @abstractmethod
    async def health(self) -> dict[str, Any]:
        """Return {'status': 'ok'|'degraded'|'down', ...}."""
        ...
