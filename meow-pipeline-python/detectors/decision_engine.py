"""
detectors/decision_engine.py
----------------------------
Final stage of the detection pipeline.
Converts AggregatedDetection → DetectionResult with confidence tier assignment.
Applies business rules: minimum threshold, corroboration boost.
"""
from __future__ import annotations

from detectors.confidence_engine import AggregatedDetection
from core.enums import ConfidenceTier, SourceType
from core.constants import RULE_VERSION
from domain.schemas import DetectionResult


# Detections below this threshold are not persisted (too noisy)
MIN_CONFIDENCE_THRESHOLD = 30


class DecisionEngine:
    """
    Converts an AggregatedDetection into a final DetectionResult.
    Applies:
      - minimum confidence threshold gate
      - confidence tier classification
      - corroboration boost (if multiple source types confirmed)
      - source type assignment
    """

    def __init__(self, min_threshold: int = MIN_CONFIDENCE_THRESHOLD) -> None:
        self._threshold = min_threshold

    def decide(
        self,
        aggregated: AggregatedDetection,
        source_type: SourceType,
        existing_confidence: int = 0,
        existing_corroborated: int = 0,
    ) -> DetectionResult | None:
        """
        Returns a DetectionResult ready for persistence, or None if below threshold.
        If the technology was previously detected (existing_confidence > 0),
        merges and boosts accordingly.
        """
        confidence = aggregated.confidence

        # Corroboration boost: if this confirms an existing detection from
        # a different source type, bump confidence by 5 (capped at 97)
        corroborated = existing_corroborated
        if existing_confidence > 0:
            confidence = min(97, max(confidence, existing_confidence) + 5)
            corroborated = existing_corroborated + 1

        # Gate
        if confidence < self._threshold:
            return None

        # Tier
        if confidence >= 90:
            tier = ConfidenceTier.VERIFIED
        elif confidence >= 70:
            tier = ConfidenceTier.LIKELY
        else:
            tier = ConfidenceTier.LOW

        return DetectionResult(
            technology_name=aggregated.technology,
            category=aggregated.category,
            confidence=confidence,
            confidence_tier=tier,
            source_type=source_type,
            evidence=aggregated.evidence,
            corroborated_sources=max(1, corroborated),
            rule_version=RULE_VERSION,
        )
