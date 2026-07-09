"""domain/__init__.py"""
from domain.schemas import (
    EvidenceItem,
    ParsedDocument,
    FetchResult,
    ParseResult,
    RawJobPosting,
    DetectionResult,
    EnrichmentResult,
    DiscoveredCompany,
    CompanyDomain,
    JobPostDomain,
    PipelineRunSummary,
)
from domain.context import PipelineContext, MetricsCollector

__all__ = [
    "EvidenceItem", "ParsedDocument", "FetchResult", "ParseResult",
    "RawJobPosting", "DetectionResult", "EnrichmentResult",
    "DiscoveredCompany", "CompanyDomain", "JobPostDomain",
    "PipelineRunSummary", "PipelineContext", "MetricsCollector",
]
