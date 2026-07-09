"""detectors/ats/workable.py — Workable job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting


class WorkableScraper(BaseATSScraper):
    """
    Fetches jobs from Workable's public jobs endpoint.
    URL: https://apply.workable.com/api/v3/accounts/{slug}/jobs
    Fallback: https://{slug}.workable.com/api/v3/accounts/{slug}/jobs
    """
    ATS_NAME = "Workable"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        urls = [
            f"https://apply.workable.com/api/v3/accounts/{slug}/jobs",
            f"https://{slug}.workable.com/api/v3/accounts/{slug}/jobs",
        ]

        for url in urls:
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, dict):
                    continue
                results_raw = data.get("results", [])
                if not results_raw:
                    continue

                results: list[RawJobPosting] = []
                for j in results_raw:
                    title = j.get("title", "")
                    dept = j.get("department", "")
                    desc = self._clean(j.get("description", ""))
                    requirements = self._clean(j.get("requirements", ""))
                    raw_text = f"{title} {dept} {desc} {requirements}".strip()
                    shortcode = j.get("shortcode", "")
                    source_url = f"https://apply.workable.com/{slug}/j/{shortcode}" if shortcode else url

                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title, raw_text=raw_text,
                            source_url=source_url, source_type="workable",
                        ))
                return results
            except Exception:
                continue
        return []
