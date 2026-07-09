"""
tests/test_phase1.py
--------------------
Phase 1 unit tests — no database or network required.
All I/O is replaced by fakes / stubs.
"""
from __future__ import annotations

import pytest

from core.enums import CrawlState
from core.state_machine import InvalidTransitionError, StateMachine
from config.exceptions import (
    FetchError,
    SSRFBlockedError,
    RobotsBlockedError,
    PersistenceError,
)
from domain.schemas import (
    DetectionResult,
    EvidenceItem,
    FetchResult,
    ParsedDocument,
    ParseResult,
    PipelineRunSummary,
)
from core.enums import ConfidenceTier, SourceType
from domain.context import MetricsCollector, PipelineContext
from domain.schemas import CompanyDomain
from storage.postgres import PostgresDriver


# ── State machine tests ───────────────────────────────────────────────────────

class TestStateMachine:
    sm = StateMachine()

    def test_valid_transitions_happy_path(self) -> None:
        state = CrawlState.PENDING
        for expected in [
            CrawlState.FETCHING,
            CrawlState.PARSING,
            CrawlState.DETECTING,
            CrawlState.ENRICHING,
            CrawlState.PERSISTING,
            CrawlState.COMPLETED,
        ]:
            state = self.sm.transition(state, expected)
        assert state == CrawlState.COMPLETED

    def test_invalid_transition_raises(self) -> None:
        with pytest.raises(InvalidTransitionError):
            self.sm.transition(CrawlState.PENDING, CrawlState.COMPLETED)

    def test_failure_stage_mapping(self) -> None:
        assert self.sm.failure_for_stage(CrawlState.FETCHING) == CrawlState.FAILED_FETCH
        assert self.sm.failure_for_stage(CrawlState.PARSING) == CrawlState.FAILED_PARSE

    def test_retry_from_failed(self) -> None:
        assert self.sm.transition(CrawlState.FAILED_FETCH, CrawlState.PENDING) == CrawlState.PENDING

    def test_is_terminal(self) -> None:
        assert StateMachine.is_terminal(CrawlState.COMPLETED)
        assert not StateMachine.is_terminal(CrawlState.FETCHING)

    def test_is_failed(self) -> None:
        assert StateMachine.is_failed(CrawlState.FAILED_FETCH)
        assert not StateMachine.is_failed(CrawlState.COMPLETED)


# ── Exception tests ────────────────────────────────────────────────────────────

class TestExceptions:
    def test_ssrf_blocked(self) -> None:
        exc = SSRFBlockedError("evil.com", "192.168.1.1")
        assert "private IP" in str(exc)
        assert exc.domain == "evil.com"
        assert exc.ip == "192.168.1.1"

    def test_robots_blocked(self) -> None:
        exc = RobotsBlockedError("example.com", "/jobs")
        assert "robots.txt" in str(exc)

    def test_exception_hierarchy(self) -> None:
        from config.exceptions import MeowError
        assert isinstance(SSRFBlockedError("a.com", "1.1.1.1"), MeowError)
        assert isinstance(PersistenceError("oops"), MeowError)


# ── Schema tests ───────────────────────────────────────────────────────────────

class TestSchemas:
    def test_fetch_result_ok(self) -> None:
        fr = FetchResult(
            url="https://example.com",
            status_code=200,
            headers={"content-type": "text/html"},
            body="<html></html>",
            elapsed_ms=42.0,
        )
        assert fr.ok is True

    def test_fetch_result_error(self) -> None:
        fr = FetchResult(
            url="https://example.com",
            status_code=503,
            headers={},
            body="",
            elapsed_ms=1.0,
            error="Service Unavailable",
        )
        assert fr.ok is False

    def test_detection_result_auto_tier_verified(self) -> None:
        dr = DetectionResult(
            technology_name="Greenhouse",
            category="ATS",
            confidence=95,
            confidence_tier=ConfidenceTier.LOW,  # should be overridden
            source_type=SourceType.JOB_TEXT,
        )
        assert dr.confidence_tier == ConfidenceTier.VERIFIED

    def test_detection_result_auto_tier_likely(self) -> None:
        dr = DetectionResult(
            technology_name="Lever",
            category="ATS",
            confidence=75,
            confidence_tier=ConfidenceTier.LOW,
            source_type=SourceType.DNS,
        )
        assert dr.confidence_tier == ConfidenceTier.LIKELY

    def test_detection_result_auto_tier_low(self) -> None:
        dr = DetectionResult(
            technology_name="Workable",
            category="ATS",
            confidence=55,
            confidence_tier=ConfidenceTier.VERIFIED,
            source_type=SourceType.WEBSITE,
        )
        assert dr.confidence_tier == ConfidenceTier.LOW


# ── MetricsCollector tests ────────────────────────────────────────────────────

class TestMetricsCollector:
    def test_stage_timing(self) -> None:
        m = MetricsCollector()
        m.start_stage("fetch")
        elapsed = m.end_stage("fetch")
        assert elapsed >= 0
        assert "fetch" in m._stage_timings

    def test_as_dict_keys(self) -> None:
        m = MetricsCollector()
        d = m.as_dict()
        assert "http_requests" in d
        assert "technologies_detected" in d
        assert "stage_timings_ms" in d


# ── Deduplication hash test ────────────────────────────────────────────────────

class TestDedupeHash:
    def test_same_input_same_hash(self) -> None:
        h1 = PostgresDriver.compute_dedupe_hash("Software Engineer", "We are looking for...")
        h2 = PostgresDriver.compute_dedupe_hash("Software Engineer", "We are looking for...")
        assert h1 == h2

    def test_different_title_different_hash(self) -> None:
        h1 = PostgresDriver.compute_dedupe_hash("Engineer", "text")
        h2 = PostgresDriver.compute_dedupe_hash("Manager", "text")
        assert h1 != h2

    def test_case_insensitive(self) -> None:
        h1 = PostgresDriver.compute_dedupe_hash("ENGINEER", "TEXT")
        h2 = PostgresDriver.compute_dedupe_hash("engineer", "text")
        assert h1 == h2
