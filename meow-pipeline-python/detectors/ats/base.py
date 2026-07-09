"""detectors/ats/base.py — Shared base for all ATS scrapers."""
from __future__ import annotations

import hashlib
from typing import Any, TYPE_CHECKING

from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("ats")


class BaseATSScraper:
    """
    Common interface for ATS job board scrapers.
    Subclasses implement `_scrape(domain, name, fetcher)`.
    """
    ATS_NAME: str = ""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        try:
            posts = await self._scrape(domain, company_name)
            _log.debug(
                "ats_scraped", ats=self.ATS_NAME,
                domain=domain, count=len(posts),
            )
            return posts
        except Exception as exc:
            _log.debug("ats_failed", ats=self.ATS_NAME, domain=domain, error=str(exc))
            return []

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        raise NotImplementedError

    @staticmethod
    def _clean(text: str) -> str:
        """Strip HTML tags and normalize whitespace."""
        import re
        text = re.sub(r"<[^>]+>", " ", text)
        return re.sub(r"\s+", " ", text).strip()
