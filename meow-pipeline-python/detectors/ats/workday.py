"""detectors/ats/workday.py — Workday job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.workday")


class WorkdayScraper(BaseATSScraper):
    """
    Scrapes job listings from Workday's client-experience-services (cxs) JSON API.
    URL: https://{slug}.myworkdayjobs.com/wday/cxs/{slug}/{board}/jobs
    """
    ATS_NAME = "Workday"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        # Try both the domain slug and company name if present
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        boards = ["External", "External_Career_Site"]
        
        for s in slugs_to_try:
            for board in boards:
                url = f"https://{s}.myworkdayjobs.com/wday/cxs/{s}/{board}/jobs"
                payload = {"appliedFacets": {}, "limit": 20, "offset": 0, "searchText": ""}
                try:
                    # Workday API requires a POST request
                    result = await self._fetcher.fetch(
                        url,
                        method="POST",
                        json=payload,
                        check_robots=False,
                    )
                    if not result.ok:
                        continue
                    
                    import json
                    data = json.loads(result.body)
                    job_postings = data.get("jobPostings", [])
                    if not job_postings:
                        continue
                        
                    results: list[RawJobPosting] = []
                    for jp in job_postings:
                        title = jp.get("title", "")
                        path = jp.get("externalPath", "")
                        
                        # Detail URL to fetch job description
                        detail_url = f"https://{s}.myworkdayjobs.com/wday/cxs/{s}/{board}/job{path}"
                        try:
                            detail_data = await self._fetcher.fetch_json(detail_url)
                            desc = self._clean(
                                detail_data.get("jobDescription", "")
                                or detail_data.get("description", "")
                            )
                        except Exception:
                            desc = ""
                            
                        # If description failed to fetch, fall back to locations/bulletin info
                        if not desc:
                            desc = f"Location: {jp.get('locationsText', '')}. Department: {jp.get('bulletinInfo', {}).get('text', '')}"
                            
                        raw_text = f"{title} {desc}".strip()
                        source_url = f"https://{s}.myworkdayjobs.com{path}" if path else url
                        
                        if title and raw_text:
                            results.append(RawJobPosting(
                                title=title,
                                raw_text=raw_text,
                                source_url=source_url,
                                source_type="workday",
                            ))
                    return results
                except Exception as exc:
                    _log.debug("workday_attempt_failed", slug=s, board=board, error=str(exc))
                    continue
        return []
