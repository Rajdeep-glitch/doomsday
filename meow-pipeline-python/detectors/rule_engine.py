"""
detectors/rule_engine.py
------------------------
Keyword and regex matching engine.
Scans raw job posting text against the loaded technology rule set.

Ported from meow-pipeline/src/detectors/generic.ts
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from monitoring.logger import get_logger

_log = get_logger("detectors.rule_engine")


@dataclass
class RuleMatch:
    technology: str
    category: str
    source_url: str
    snippet: str
    keyword_hit: str
    job_title: str = ""


@dataclass
class TechnologyRule:
    id: str
    name: str
    category: str
    keywords: list[str] = field(default_factory=list)
    regexes: list[str] = field(default_factory=list)

    @property
    def effective_keywords(self) -> list[str]:
        return self.keywords if self.keywords else [self.name]


COMMON_WORDS_AND_SHORT_TERMS = {
    "history", "slice", "cursor", "control", "unless", "qualified", 
    "standard", "scale", "next", "react", "c", "go", "r", "d", 
    "python", "perl", "java", "rust", "swift", "kotlin", "spring",
    "must", "will", "can", "have", "with", "about", "contact",
    "support", "sales", "office", "team", "work", "job", "help",
    "post", "free", "open", "base", "site", "page", "link", "web"
}


def get_keyword_regex(keyword: str, case_sensitive: bool = False) -> re.Pattern[str]:
    """
    Generates a RegExp pattern for a keyword that handles word boundaries.
    Standard \b fails for keywords starting or ending with non-word chars (like .NET or C++).
    """
    escaped = re.escape(keyword)
    start_boundary = r"\b" if re.match(r"^\w", keyword) else r"(?:^|\s|[^a-zA-Z0-9_])"
    end_boundary = r"\b" if re.search(r"\w$", keyword) else r"(?:$|\s|[^a-zA-Z0-9_])"
    flags = 0 if case_sensitive else re.IGNORECASE
    return re.compile(start_boundary + escaped + end_boundary, flags)


class RuleEngine:
    """
    Matches a single job posting text against all loaded technology rules.
    Returns a list of RuleMatch objects — one per technology matched.
    """

    def __init__(self, technologies: list[TechnologyRule]) -> None:
        self._techs = technologies
        # Pre-compile regexes for both custom regexes and keyword boundaries
        self._compiled: dict[str, list[re.Pattern[str]]] = {}
        self._keyword_regexes: dict[str, list[tuple[str, re.Pattern[str]]]] = {}
        self._lowercase_keywords: dict[str, list[str]] = {}

        for tech in technologies:
            # Custom regexes
            custom_patterns = []
            for rx in tech.regexes:
                try:
                    custom_patterns.append(re.compile(rx, re.IGNORECASE))
                except re.error:
                    _log.warning("invalid_regex", tech=tech.name, pattern=rx)
            self._compiled[tech.id] = custom_patterns

            # Keyword-derived boundary-aware regexes
            kw_patterns = []
            lowered_kws = []
            for kw in tech.effective_keywords:
                kw_lower = kw.lower().strip()
                is_case_sensitive = len(kw_lower) <= 3 or kw_lower in COMMON_WORDS_AND_SHORT_TERMS
                kw_patterns.append((kw, get_keyword_regex(kw, case_sensitive=is_case_sensitive)))
                lowered_kws.append(kw_lower)
            self._keyword_regexes[tech.id] = kw_patterns
            self._lowercase_keywords[tech.id] = lowered_kws

    def match(
        self,
        raw_text: str,
        source_url: str,
        job_title: str,
        company_domain: str,
        company_name: str | None,
    ) -> list[RuleMatch]:
        """
        Scan raw_text against all technology rules.
        Returns one RuleMatch per technology that was detected.
        """
        results: list[RuleMatch] = []
        raw_text_lower = raw_text.lower()

        for tech in self._techs:
            # Fast substring pre-filter: if none of the keywords are present, skip completely
            lowered_kws = self._lowercase_keywords.get(tech.id, [])
            if lowered_kws and not any(kw in raw_text_lower for kw in lowered_kws):
                continue

            # Self-reference guard — skip if tech name matches company identity
            if self._is_self_ref(tech.name, company_domain, company_name):
                continue

            hit_keyword = ""
            snippet = ""

            # 1. Regex-based keyword matching (applying regex on top of keyword attributes)
            for kw, pattern in self._keyword_regexes.get(tech.id, []):
                if self._is_self_ref(kw, company_domain, company_name):
                    continue
                if kw.lower() not in raw_text_lower:
                    continue
                m = pattern.search(raw_text)
                if m:
                    start, end = m.span()
                    snippet = raw_text[max(0, start - 60): end + 140].strip()
                    hit_keyword = kw
                    break

            # 2. Custom Regex matching (runs only if keywords didn't match)
            if not hit_keyword:
                for pattern in self._compiled.get(tech.id, []):
                    m = pattern.search(raw_text)
                    if m:
                        start, end = m.span()
                        snippet = raw_text[max(0, start - 60): end + 140].strip()
                        hit_keyword = m.group(0)
                        break

            if hit_keyword:
                results.append(
                    RuleMatch(
                        technology=tech.name,
                        category=tech.category,
                        source_url=source_url,
                        snippet=snippet[:200],
                        keyword_hit=hit_keyword,
                        job_title=job_title,
                    )
                )

        return results

    @staticmethod
    def _is_self_ref(tech_name: str, domain: str, company_name: str | None) -> bool:
        """Return True if the technology name is the company's own product."""
        t = re.sub(r"[^a-z0-9]", "", tech_name.lower())
        if not t:
            return False
        d = re.sub(r"[^a-z0-9]", "", domain.lower())
        n = re.sub(r"[^a-z0-9]", "", (company_name or "").lower())
        # For short names, require exact match to prevent false positive skips
        if len(t) <= 2:
            return (t == d) or (bool(n) and t == n)
        return (t in d) or (bool(n) and t in n)
