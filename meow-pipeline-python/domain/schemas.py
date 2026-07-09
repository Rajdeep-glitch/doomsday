"""
domain/schemas.py
-----------------
Standardized Pydantic result models for every pipeline stage.

Dependency rule:
  - Imports ONLY from core/ and the Python standard library.
  - No imports from services/, storage/, adapters/, or config/.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, model_validator

from core.enums import (
    ConfidenceTier,
    CountrySource,
    FailureReason,
    SourceType,
)
from core.constants import RULE_VERSION


# ── Low-level building blocks ──────────────────────────────────────────────────

class EvidenceItem(BaseModel):
    """A single piece of evidence that supports a technology detection."""
    source: str                   # e.g. "DNS MX", "HTTP Headers", "Job Text"
    url: str                      # URL or pseudo-URL (e.g. "dns://example.com")
    snippet: str                  # ≤ 200-char excerpt from raw content
    date: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    rule_version: str = RULE_VERSION


class ParsedDocument(BaseModel):
    """
    Normalised representation of a fetched page, returned by every parser.
    All downstream detectors consume this structure regardless of the
    underlying parser (selectolax, lxml, json, rss…).
    """
    url: str
    status_code: int
    title: str = ""
    meta_description: str = ""
    meta_generator: str = ""
    og_site_name: str = ""
    headers: dict[str, str] = Field(default_factory=dict)
    scripts: list[str] = Field(default_factory=list)    # src attributes
    links: list[str] = Field(default_factory=list)      # href attributes
    text: str = ""                                       # visible text body
    json_ld: list[dict[str, Any]] = Field(default_factory=list)
    inline_scripts: list[str] = Field(default_factory=list)  # inline <script> contents
    fetched_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# ── Stage result models ────────────────────────────────────────────────────────

class FetchResult(BaseModel):
    """Returned by FetcherService after every HTTP request."""
    url: str
    status_code: int
    headers: dict[str, str]
    body: str                         # raw response body (text)
    elapsed_ms: float
    redirected_to: str | None = None
    proxy_used: str | None = None
    browser_rendered: bool = False
    error: str | None = None          # populated on non-2xx or exception

    @property
    def ok(self) -> bool:
        return self.error is None and 200 <= self.status_code < 300


class ParseResult(BaseModel):
    """Returned by ParserService."""
    document: ParsedDocument
    parser_type: str          # "html", "json", "rss" …
    parse_errors: list[str] = Field(default_factory=list)


class RawJobPosting(BaseModel):
    """Scraped job listing before deduplication or detection."""
    title: str
    raw_text: str
    source_url: str
    posted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    source_type: str = "job_board"    # matches DB sourceType column


class DetectionResult(BaseModel):
    """Final output of the full detection pipeline for one technology."""
    technology_name: str
    technology_id: str | None = None  # filled after DB lookup
    category: str
    confidence: int = Field(ge=0, le=100)
    confidence_tier: ConfidenceTier
    source_type: SourceType
    evidence: list[EvidenceItem] = Field(default_factory=list)
    corroborated_sources: int = 1
    rule_version: str = RULE_VERSION

    @model_validator(mode="after")
    def compute_tier(self) -> "DetectionResult":
        if self.confidence >= 90:
            self.confidence_tier = ConfidenceTier.VERIFIED
        elif self.confidence >= 70:
            self.confidence_tier = ConfidenceTier.LIKELY
        else:
            self.confidence_tier = ConfidenceTier.LOW
        return self


class EnrichmentResult(BaseModel):
    """Returned by adapters and the EnrichmentService."""
    country: str
    source: CountrySource
    verified: bool = False
    confidence: str = "low"    # "high" | "low"


class DiscoveredCompany(BaseModel):
    """A company entry returned by a discovery source."""
    domain: str
    name: str | None = None
    country: str | None = None
    country_source: str | None = None


class CompanyDomain(BaseModel):
    """
    Rich company record used as the in-memory currency throughout the pipeline.
    Maps 1-to-1 with the `companies` SQL table.
    """
    id: str | None = None
    domain: str
    name: str | None = None
    industry: str | None = None
    employee_count: int | None = None
    country: str | None = None
    country_source: str | None = None
    state: str | None = None


class JobPostDomain(BaseModel):
    """In-memory job post record ready for persistence."""
    company_id: str
    source_url: str
    source_type: str
    title: str
    raw_text: str
    posted_at: datetime
    dedupe_hash: str


class PipelineRunSummary(BaseModel):
    """Emitted at the end of each company scan."""
    company_domain: str
    job_id: str
    success: bool
    failure_reason: FailureReason | None = None
    detections_count: int = 0
    job_posts_count: int = 0
    elapsed_ms: float = 0.0
    final_state: str = ""
