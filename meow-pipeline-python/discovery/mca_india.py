"""
discovery/mca_india.py
-----------------------
Discovers active tech companies in India by searching quickcompany.in registries
and validating their domain existence via DNS resolution.
"""
from __future__ import annotations

import asyncio
import re
import socket
from typing import TYPE_CHECKING, Any

from domain.schemas import DiscoveredCompany
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("discovery.mca_india")

SEARCH_KEYWORDS = [
    "software", "technology", "digital", "technologies", "solutions",
    "consulting", "services", "analytics", "data", "cloud",
    "enterprise", "cyber", "mobile", "ai", "machine learning",
]


def _slug_to_name(slug: str) -> str:
    return " ".join(w.capitalize() for w in slug.split("-") if w)


def _domain_from_name(company_name: str) -> list[str]:
    normalized = company_name.lower()
    normalized = re.sub(r"[^a-z0-9\s]", "", normalized).strip()
    parts = normalized.split()
    if not parts:
        return []

    candidates: list[str] = []
    suffixes = [
        "private limited", "limited", "pvt ltd", "ltd", "llp", "p ltd",
        "corporation", "corp", "inc", "incorporated", "company"
    ]
    
    base = normalized
    for suffix in suffixes:
        if base.endswith(" " + suffix) or base.endswith(" " + suffix.replace(".", "").strip()):
            base = base[:-len(suffix)].strip()
            
    # Also try removing the last word if it's a common corporate suffix
    parts_base = base.split()
    if parts_base:
        last_word = parts_base[-1]
        if last_word in ["pvt", "ltd", "llp", "inc", "corp", "co", "limited", "private"]:
            base = " ".join(parts_base[:-1])

    slug = re.sub(r"[^a-z0-9]", "", base)
    if len(slug) >= 4:
        candidates.append(slug + ".com")
        candidates.append(slug + ".in")

    # Also try the first two meaningful words
    meaningful_words = [
        w for w in parts_base
        if w not in ["the", "and", "of", "for", "in", "pvt", "ltd", "llp", "inc", "corp", "co", "services", "solutions", "technologies", "software", "technology", "consulting", "systems", "digital", "global", "india", "private", "limited"]
    ]
    if len(meaningful_words) >= 2:
        short_slug = "".join(meaningful_words[:2])
        short_slug = re.sub(r"[^a-z0-9]", "", short_slug)
        if len(short_slug) >= 3:
            candidates.append(short_slug + ".com")
            candidates.append(short_slug + ".in")

    return list(set(candidates))


class MCAIndiaDiscovery:
    """Discovers Indian corporate entities via quickcompany.in."""

    def __init__(self, fetcher: "FetcherService", resolver: Any = None) -> None:
        self._fetcher = fetcher
        self._resolver = resolver

    async def _verify_domain(self, domain: str) -> bool:
        """Resolve A record to check if domain exists."""
        try:
            if self._resolver:
                answers = await self._resolver.resolve(domain, "A")
                return len(answers) > 0
            else:
                loop = asyncio.get_event_loop()
                await loop.getaddrinfo(domain, None, type=socket.SOCK_STREAM)
                return True
        except Exception:
            return False

    async def _search_company_names(self, keyword: str) -> list[str]:
        names: list[str] = []
        url = f"https://www.quickcompany.in/company?utf8=%E2%9C%93&q={keyword}&commit=Search"
        try:
            fetch_result = await self._fetcher.fetch(url, check_robots=False)
            if not fetch_result.ok:
                return names

            body = fetch_result.body
            matches = re.findall(r'href="/company/([^"]+)"', body)
            if not matches:
                return names

            slugs = list(set(matches))
            for slug in slugs:
                names.append(_slug_to_name(slug))
        except Exception as exc:
            _log.debug("search_failed", keyword=keyword, error=str(exc))
        return names

    async def discover(self, batch_size: int = 100) -> list[DiscoveredCompany]:
        results: list[DiscoveredCompany] = []
        seen_names: set[str] = set()
        seen_domains: set[str] = set()

        for keyword in SEARCH_KEYWORDS:
            names = await self._search_company_names(keyword)
            _log.info("mca_india_keyword_search", keyword=keyword, found_names=len(names))

            for name in names:
                name_lower = name.lower()
                if name_lower in seen_names:
                    continue
                seen_names.add(name_lower)

                if len(results) >= batch_size:
                    break

                domain_candidates = _domain_from_name(name)
                for domain in domain_candidates:
                    if domain in seen_domains:
                        continue
                    seen_domains.add(domain)

                    verified = await self._verify_domain(domain)
                    if verified:
                        results.append(
                            DiscoveredCompany(
                                name=name,
                                domain=domain,
                                country="India",
                                country_source="registry",
                            )
                        )
                        _log.info("mca_india_discovered", name=name, domain=domain)
                        break

                await asyncio.sleep(0.1)  # rate politeness

            if len(results) >= batch_size:
                break
            await asyncio.sleep(0.5)

        _log.info("mca_india_discovery_complete", total_discovered=len(results))
        return results
