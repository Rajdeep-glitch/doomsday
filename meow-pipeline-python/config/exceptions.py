"""
config/exceptions.py
--------------------
Custom exception taxonomy.  All exceptions inherit from MeowError so callers
can catch the entire hierarchy with a single except clause when needed.

Dependency rule: this module imports ONLY from the standard library and core/.
"""
from __future__ import annotations

from core.enums import FailureReason


class MeowError(Exception):
    """Root exception for the entire pipeline."""

    def __init__(self, message: str, reason: FailureReason = FailureReason.UNKNOWN) -> None:
        super().__init__(message)
        self.reason: FailureReason = reason


# ── Network / HTTP ─────────────────────────────────────────────────────────────
class FetchError(MeowError):
    """HTTP request failed (non-2xx, connection refused, read timeout, etc.)."""

    def __init__(self, message: str, status_code: int | None = None) -> None:
        reason = FailureReason.HTTP_ERROR if status_code else FailureReason.TIMEOUT
        super().__init__(message, reason)
        self.status_code = status_code


class SSRFBlockedError(FetchError):
    """The resolved IP address falls within a private/loopback range."""

    def __init__(self, domain: str, ip: str) -> None:
        super().__init__(f"SSRF blocked: {domain!r} resolved to private IP {ip!r}")
        self.reason = FailureReason.SSRF_BLOCKED
        self.domain = domain
        self.ip = ip


class RobotsBlockedError(FetchError):
    """The site's robots.txt explicitly disallows crawling the requested path."""

    def __init__(self, domain: str, path: str) -> None:
        super().__init__(f"robots.txt blocks {domain!r} at path {path!r}")
        self.reason = FailureReason.ROBOTS_BLOCKED


class DNSError(FetchError):
    """DNS resolution failed."""

    def __init__(self, domain: str, detail: str = "") -> None:
        super().__init__(f"DNS resolution failed for {domain!r}: {detail}")
        self.reason = FailureReason.DNS_FAILED
        self.domain = domain


class ResponseTooLargeError(FetchError):
    """Response body exceeded the configured byte limit."""

    def __init__(self, url: str, limit: int) -> None:
        super().__init__(f"Response from {url!r} exceeded {limit:,} byte limit")
        self.reason = FailureReason.RESPONSE_TOO_LARGE


# ── Parsing ────────────────────────────────────────────────────────────────────
class ParserError(MeowError):
    """HTML/JSON/XML parsing failed."""

    def __init__(self, message: str, parser: str = "") -> None:
        super().__init__(message, FailureReason.PARSE_ERROR)
        self.parser = parser


# ── Detection ──────────────────────────────────────────────────────────────────
class DetectionError(MeowError):
    """Technology detection or confidence calculation failed."""

    def __init__(self, message: str, tech_name: str = "") -> None:
        super().__init__(message, FailureReason.UNKNOWN)
        self.tech_name = tech_name


# ── Enrichment ─────────────────────────────────────────────────────────────────
class EnrichmentError(MeowError):
    """Registry lookup or geolocation enrichment failed."""

    def __init__(self, message: str, source: str = "") -> None:
        super().__init__(message, FailureReason.UNKNOWN)
        self.source = source


class CircuitOpenError(EnrichmentError):
    """The circuit breaker for an external registry is currently open."""

    def __init__(self, service: str) -> None:
        super().__init__(f"Circuit breaker OPEN for {service!r} — skipping", source=service)


# ── Persistence ────────────────────────────────────────────────────────────────
class PersistenceError(MeowError):
    """Database write or transaction failed."""

    def __init__(self, message: str, operation: str = "") -> None:
        super().__init__(message, FailureReason.UNKNOWN)
        self.operation = operation


# ── Configuration ──────────────────────────────────────────────────────────────
class ConfigurationError(MeowError):
    """Invalid or missing configuration value detected at startup."""


# ── State machine ──────────────────────────────────────────────────────────────
class InvalidStateTransitionError(MeowError):
    """A crawl job attempted an illegal state transition."""

    def __init__(self, from_state: str, to_state: str) -> None:
        super().__init__(f"Invalid transition {from_state!r} → {to_state!r}")
        self.from_state = from_state
        self.to_state = to_state
