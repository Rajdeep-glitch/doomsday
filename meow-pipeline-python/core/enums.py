"""
core/enums.py
-------------
All application-level enumerations.  No imports from other app layers.
"""
from enum import Enum, auto


# ── Crawl-job state machine states ─────────────────────────────────────────────
class CrawlState(str, Enum):
    """
    Explicit lifecycle states for every crawl job.

    Transitions:
        PENDING → FETCHING → PARSING → DETECTING → ENRICHING → PERSISTING → COMPLETED
        Any state → FAILED_<stage>  (on unrecoverable error at that stage)
        FAILED_* → PENDING          (when a retry is queued)
    """
    PENDING            = "pending"
    FETCHING           = "fetching"
    PARSING            = "parsing"
    DETECTING          = "detecting"
    ENRICHING          = "enriching"
    PERSISTING         = "persisting"
    COMPLETED          = "completed"
    DONE               = "done"    # alias used by coordinator

    # Granular failure states for surgical retry / alert logic
    FAILED             = "failed"  # generic alias used by coordinator
    FAILED_FETCH       = "failed_fetch"
    FAILED_PARSE       = "failed_parse"
    FAILED_DETECTION   = "failed_detection"
    FAILED_ENRICHMENT  = "failed_enrichment"
    FAILED_PERSISTENCE = "failed_persistence"


# ── Confidence tiers exposed via the REST API ──────────────────────────────────
class ConfidenceTier(str, Enum):
    VERIFIED = "Verified"   # ≥ 90
    LIKELY   = "Likely"     # 70–89
    LOW      = "Low"        # < 70


# ── Detection source type ──────────────────────────────────────────────────────
class SourceType(str, Enum):
    DNS      = "dns"
    WEBSITE  = "website"
    JOB_TEXT = "job_text"
    AI       = "ai"          # reserved for Phase 5+


# ── Country resolution methods ─────────────────────────────────────────────────
class CountrySource(str, Enum):
    CCTLD              = "cctld"
    UK_COMPANIES_HOUSE = "uk_companies_house"
    FRANCE_SIRENE      = "france_sirene"
    SWISS_ZEFIX        = "swiss_zefix"
    WHOIS              = "whois"
    IP_GEOLOCATION     = "ip_geolocation"


# ── Crawl failure reasons ──────────────────────────────────────────────────────
class FailureReason(str, Enum):
    TIMEOUT            = "timeout"
    SSRF_BLOCKED       = "ssrf_blocked"
    DNS_FAILED         = "dns_failed"
    HTTP_ERROR         = "http_error"
    PARSE_ERROR        = "parse_error"
    ROBOTS_BLOCKED     = "robots_blocked"
    RESPONSE_TOO_LARGE = "response_too_large"
    BROWSER_ERROR      = "browser_error"
    PROXY_FAILED       = "proxy_failed"
    CIRCUIT_OPEN       = "circuit_open"
    UNKNOWN            = "unknown"


# ── HTTP status code categories ────────────────────────────────────────────────
class HttpCategory(str, Enum):
    SUCCESS     = "2xx"
    REDIRECT    = "3xx"
    CLIENT_ERR  = "4xx"
    SERVER_ERR  = "5xx"


# ── Parser types ───────────────────────────────────────────────────────────────
class ParserType(str, Enum):
    HTML    = "html"
    JSON    = "json"
    XML     = "xml"
    RSS     = "rss"
    ROBOTS  = "robots"
