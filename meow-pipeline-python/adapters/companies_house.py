"""
adapters/companies_house.py
----------------------------
UK Companies House API — verifies company country as United Kingdom.
Free tier, no key required for basic search.

Ported from meow-pipeline/src/sources/verifyUkCompaniesHouse.ts
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("adapters.companies_house")

_API = "https://api.company-information.service.gov.uk"


class CompaniesHouseAdapter:
    """Looks up a company name in UK Companies House registry."""

    def __init__(self, fetcher: "FetcherService", api_key: str = "") -> None:
        self._fetcher = fetcher
        self._api_key = api_key  # optional — CH API allows anonymous with rate limits

    async def verify(self, company_name: str) -> dict | None:
        """Returns {country, source} if found, else None."""
        try:
            headers = {}
            if self._api_key:
                import base64
                token = base64.b64encode(f"{self._api_key}:".encode()).decode()
                headers["Authorization"] = f"Basic {token}"

            data = await self._fetcher.fetch_json(
                f"{_API}/search/companies?q={company_name}&items_per_page=3",
                headers=headers,
            )
            items = data.get("items", []) if isinstance(data, dict) else []

            for item in items:
                title = item.get("title", "").lower()
                name_lower = company_name.lower()
                # Require at least partial name match to avoid false positives
                if name_lower[:8] in title or title[:8] in name_lower:
                    return {"country": "United Kingdom", "source": "uk_companies_house"}
        except Exception as exc:
            _log.debug("ch_lookup_failed", company=company_name, error=str(exc))
        return None
