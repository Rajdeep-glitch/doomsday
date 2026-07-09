"""detectors/ats/ashby.py — Ashby HQ job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting


class AshbyScraper(BaseATSScraper):
    """
    Fetches jobs from Ashby's JSON API (v1 and v2 endpoints).
    Endpoint: https://api.ashbyhq.com/posting-api/job-board/{slug}
    """
    ATS_NAME = "Ashby"
    _API = "https://api.ashbyhq.com/posting-api/job-board"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        url = f"{self._API}/{slug}?includeCompensation=false"

        data = await self._fetcher.fetch_json(url)
        if not isinstance(data, dict):
            return []

        jobs = data.get("jobPostings", [])
        results: list[RawJobPosting] = []

        for j in jobs:
            title = j.get("title", "")
            desc = self._clean(j.get("descriptionHtml", "") or j.get("description", ""))
            dept = j.get("departmentName", "")
            raw_text = f"{title} {dept} {desc}".strip()
            source_url = j.get("jobUrl", url)

            if title and raw_text:
                results.append(RawJobPosting(
                    title=title, raw_text=raw_text,
                    source_url=source_url, source_type="ashby",
                ))

        return results
