"""detectors/ats/lever.py — Lever job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting


class LeverScraper(BaseATSScraper):
    """
    Fetches jobs from Lever's JSON API.
    Endpoint: https://api.lever.co/v0/postings/{slug}?mode=json
    """
    ATS_NAME = "Lever"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        url = f"https://api.lever.co/v0/postings/{slug}?mode=json"

        data = await self._fetcher.fetch_json(url)
        if not isinstance(data, list):
            return []

        results: list[RawJobPosting] = []
        for j in data:
            title = j.get("text", "")
            desc = j.get("descriptionPlain", "") or self._clean(j.get("description", ""))
            lists_text = " ".join(
                item.get("content", "")
                for lst in j.get("lists", [])
                for item in lst.get("content", [])
                if isinstance(item, dict)
            )
            raw_text = f"{title} {desc} {lists_text}".strip()
            source_url = j.get("hostedUrl", url)

            if title and raw_text:
                results.append(RawJobPosting(
                    title=title, raw_text=raw_text,
                    source_url=source_url, source_type="lever",
                ))

        return results
