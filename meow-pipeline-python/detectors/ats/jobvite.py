"""detectors/ats/jobvite.py — Jobvite job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.jobvite")


class JobviteScraper(BaseATSScraper):
    """
    Scrapes job listings from Jobvite's company careers feed.
    URL: https://www.jobvite.com/CompanyJobs/Careers.aspx?c={slug}&m=Show%20Jobs&f=json
    """
    ATS_NAME = "Jobvite"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://www.jobvite.com/CompanyJobs/Careers.aspx?c={s}&m=Show%20Jobs&f=json"
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, list):
                    continue
                
                results: list[RawJobPosting] = []
                for jp in data:
                    title = jp.get("title", "")
                    desc = self._clean(jp.get("description", "") or "")
                    category = jp.get("category", "")
                    
                    raw_text = f"{title} {category} {desc}".strip()
                    source_url = jp.get("detail-url") or url
                    
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=source_url,
                            source_type="jobvite",
                        ))
                return results
            except Exception as exc:
                _log.debug("jobvite_attempt_failed", slug=s, error=str(exc))
                continue
        return []
