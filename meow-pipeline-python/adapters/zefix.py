"""
adapters/zefix.py
-----------------
Swiss Zefix (SHAB) API — verifies company country as Switzerland.
Free, no key required.

Ported from meow-pipeline/src/sources/verifySwissZefix.ts
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("adapters.zefix")

_API = "https://www.zefix.ch/ZefixREST/api/v1/firm/search.json"


class ZefixAdapter:
    """Looks up a company name in the Swiss Zefix company registry."""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def verify(self, company_name: str) -> dict | None:
        try:
            payload = {"name": company_name, "maxEntries": 3, "activeOnly": True}
            result = await self._fetcher.fetch(
                _API,
                method="POST",
                json=payload,
                check_robots=False,
            )
            if not result.ok:
                return None
            import json
            data = json.loads(result.body)
            items = data.get("list", []) if isinstance(data, dict) else []
            for item in items:
                name = (item.get("name", "") or "").lower()
                if company_name.lower()[:6] in name:
                    return {"country": "Switzerland", "source": "swiss_zefix"}
        except Exception as exc:
            _log.debug("zefix_lookup_failed", company=company_name, error=str(exc))
        return None
