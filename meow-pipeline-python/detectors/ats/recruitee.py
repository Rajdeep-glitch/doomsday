"""detectors/ats/recruitee.py — Recruitee job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.recruitee")


class RecruiteeScraper(BaseATSScraper):
    """
    Scrapes job listings from Recruitee's public offers API.
    URL: https://{slug}.recruitee.com/api/offers/
    """
    ATS_NAME = "Recruitee"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://{s}.recruitee.com/api/offers/"
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, dict):
                    continue
                
                offers = data.get("offers", [])
                if not offers:
                    continue
                    
                results: list[RawJobPosting] = []
                for o in offers:
                    title = o.get("title", "")
                    desc = self._clean(o.get("description", "") or "")
                    reqs = self._clean(o.get("requirements", "") or "")
                    dept = o.get("department", "")
                    
                    raw_text = f"{title} {dept} {desc} {reqs}".strip()
                    source_url = o.get("careers_url") or f"https://{s}.recruitee.com/o/{o.get('slug', '')}"
                    
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=source_url,
                            source_type="recruitee",
                        ))
                return results
            except Exception as exc:
                _log.debug("recruitee_attempt_failed", slug=s, error=str(exc))
                continue
        return []
