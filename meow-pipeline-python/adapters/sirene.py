"""
adapters/sirene.py
------------------
France INSEE Sirene API — verifies company country as France.
Free, no key required for basic search.

Ported from meow-pipeline/src/sources/verifyFranceSirene.ts
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("adapters.sirene")

_API = "https://recherche-entreprises.api.gouv.fr/search"


class SireneAdapter:
    """Looks up a company name in the French Sirene business registry."""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def verify(self, company_name: str) -> dict | None:
        try:
            data = await self._fetcher.fetch_json(
                f"{_API}?q={company_name}&per_page=3"
            )
            results = data.get("results", []) if isinstance(data, dict) else []

            for item in results:
                nom = (item.get("nom_complet", "") or "").lower()
                name_lower = company_name.lower()
                if name_lower[:6] in nom or nom[:6] in name_lower:
                    return {"country": "France", "source": "france_sirene"}
        except Exception as exc:
            _log.debug("sirene_lookup_failed", company=company_name, error=str(exc))
        return None
