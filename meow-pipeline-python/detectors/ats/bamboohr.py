"""detectors/ats/bamboohr.py — BambooHR job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.bamboohr")


class BambooHRScraper(BaseATSScraper):
    """
    Scrapes job listings from BambooHR's public embed JSON API.
    URL: https://{slug}.bamboohr.com/jobs/embed2.php
    """
    ATS_NAME = "BambooHR"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://{s}.bamboohr.com/jobs/embed2.php"
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, list):
                    continue
                
                results: list[RawJobPosting] = []
                for jp in data:
                    title = jp.get("title", "")
                    job_id = jp.get("id", "")
                    dept = jp.get("department", "")
                    
                    # Fetch detailed page if ID is present
                    desc = ""
                    if job_id:
                        try:
                            detail_url = f"https://{s}.bamboohr.com/jobs/view.php?id={job_id}"
                            detail_res = await self._fetcher.fetch(detail_url, check_robots=False)
                            if detail_res.ok:
                                desc = self._clean(detail_res.body)
                        except Exception:
                            pass
                    
                    if not desc:
                        desc = f"Department: {dept}. Location: {jp.get('location', {}).get('city', '')}"
                        
                    raw_text = f"{title} {dept} {desc}".strip()
                    source_url = f"https://{s}.bamboohr.com/jobs/view.php?id={job_id}" if job_id else url
                    
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=source_url,
                            source_type="bamboohr",
                        ))
                return results
            except Exception as exc:
                _log.debug("bamboohr_attempt_failed", slug=s, error=str(exc))
                continue
        return []
