"""
discovery/ycombinator.py
------------------------
Discovers companies from the YC Companies directory (HN Algolia API).
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from domain.schemas import DiscoveredCompany
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("discovery.ycombinator")

_API = "https://hn.algolia.com/api/v1/search"


class YCombinatorDiscovery:
    """Fetches active YC companies via the HN Algolia public API."""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def discover(self, batch_size: int = 100) -> list[DiscoveredCompany]:
        results: list[DiscoveredCompany] = []
        try:
            # Use the YC companies list from the official source
            data = await self._fetcher.fetch_json(
                "https://www.ycombinator.com/companies.json",
                check_robots=False,
            )
            companies = data if isinstance(data, list) else []

            for c in companies[:batch_size]:
                website = c.get("website", "") or ""
                if not website:
                    continue
                domain = (
                    website.replace("https://", "").replace("http://", "")
                    .rstrip("/").split("/")[0]
                )
                if domain and "." in domain:
                    results.append(DiscoveredCompany(
                        domain=domain,
                        name=c.get("name"),
                        country=c.get("country"),
                    ))
        except Exception as exc:
            _log.warning("yc_discovery_failed", error=str(exc))
        return results
