"""detectors/ats/greenhouse.py — Greenhouse job board scraper."""
from __future__ import annotations

import re
from typing import Any

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting


class GreenhouseScraper(BaseATSScraper):
    """
    Fetches jobs from Greenhouse's JSON API.
    Endpoint: https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true
    The slug is derived from the company domain by trying common patterns.
    """
    ATS_NAME = "Greenhouse"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower().replace("-", "")
        urls_to_try = [
            f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true",
        ]
        # Also try with dashes preserved
        slug_dash = domain.split(".")[0].lower()
        if slug_dash != slug:
            urls_to_try.append(
                f"https://boards-api.greenhouse.io/v1/boards/{slug_dash}/jobs?content=true"
            )

        for url in urls_to_try:
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, dict) or "jobs" not in data:
                    continue
                jobs = data.get("jobs", [])
                if not jobs:
                    continue
                return [
                    RawJobPosting(
                        title=j.get("title", ""),
                        raw_text=self._clean(
                            j.get("content", "")
                            + " " + j.get("title", "")
                        ),
                        source_url=j.get("absolute_url", url),
                        source_type="greenhouse",
                    )
                    for j in jobs
                    if j.get("title")
                ]
            except Exception:
                continue
        return []
