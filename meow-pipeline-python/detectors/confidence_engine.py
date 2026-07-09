"""
detectors/confidence_engine.py
-------------------------------
Aggregates multiple RuleMatch instances for the same technology
across multiple job posts into a single confidence score.

Ported and extended from meow-pipeline/src/confidence.ts
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from detectors.rule_engine import RuleMatch
from domain.schemas import EvidenceItem


@dataclass
class AggregatedDetection:
    technology: str
    category: str
    confidence: int          # 0–100
    evidence: list[EvidenceItem]
    match_count: int
    unique_jobs: int


class ConfidenceEngine:
    """
    Converts a list of RuleMatch hits (one per job post per technology)
    into a single AggregatedDetection with a calibrated confidence score.

    Scoring model (ported from TypeScript, extended):
    - base score per match: +15
    - diminishing returns after 3 matches (log scale)
    - unique job titles boost: +5 per extra unique title (capped at +15)
    - cap at 97 (never 100 — 100 is reserved for direct/DNS evidence)
    """

    BASE_PER_MATCH = 15
    MAX_DIMINISHING = 3
    UNIQUE_TITLE_BOOST = 5
    HARD_CAP = 97

    def aggregate(self, matches: list[RuleMatch]) -> AggregatedDetection | None:
        if not matches:
            return None

        # Deduplicate evidence by (source_url, keyword) pairs
        seen_pairs: set[tuple[str, str]] = set()
        unique_evidence: list[RuleMatch] = []
        for m in matches:
            key = (m.source_url, m.keyword_hit.lower()[:30])
            if key not in seen_pairs:
                seen_pairs.add(key)
                unique_evidence.append(m)

        n = len(unique_evidence)
        tech = matches[0].technology
        cat = matches[0].category

        # Base score
        if n <= self.MAX_DIMINISHING:
            score = n * self.BASE_PER_MATCH
        else:
            score = (
                self.MAX_DIMINISHING * self.BASE_PER_MATCH
                + int(math.log(n - self.MAX_DIMINISHING + 1, 2) * 10)
            )

        # Unique job title boost
        unique_titles = len({m.job_title for m in matches if m.job_title})
        score += min(self.UNIQUE_TITLE_BOOST * (unique_titles - 1), 15)

        # Clamp
        confidence = max(10, min(score, self.HARD_CAP))

        # Build evidence list (up to 5 items)
        evidence_items = [
            EvidenceItem(
                source="Job Text",
                url=m.source_url,
                snippet=m.snippet,
            )
            for m in unique_evidence[:5]
        ]

        return AggregatedDetection(
            technology=tech,
            category=cat,
            confidence=confidence,
            evidence=evidence_items,
            match_count=n,
            unique_jobs=unique_titles,
        )

    def aggregate_direct(
        self,
        technology: str,
        category: str,
        confidence: int,
        evidence_dicts: list[dict[str, Any]],
    ) -> AggregatedDetection:
        """Wrap a direct detection (DNS/Website) into AggregatedDetection form."""
        from datetime import datetime, timezone
        evidence_items = [
            EvidenceItem(
                source=e.get("source", "Direct"),
                url=e.get("url", ""),
                snippet=e.get("snippet", ""),
            )
            for e in evidence_dicts[:5]
        ]
        return AggregatedDetection(
            technology=technology,
            category=category,
            confidence=confidence,
            evidence=evidence_items,
            match_count=1,
            unique_jobs=0,
        )
