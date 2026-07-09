"""detectors/ats/smartrecruiters.py — SmartRecruiters job board scraper."""
from __future__ import annotations

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.smartrecruiters")


class SmartRecruitersScraper(BaseATSScraper):
    """
    Scrapes job listings from SmartRecruiters' public company postings API.
    URL: https://api.smartrecruiters.com/v1/companies/{slug}/postings
    """
    ATS_NAME = "SmartRecruiters"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://api.smartrecruiters.com/v1/companies/{s}/postings"
            try:
                data = await self._fetcher.fetch_json(url)
                if not isinstance(data, dict):
                    continue
                
                postings = data.get("content", [])
                if not postings:
                    continue
                    
                results: list[RawJobPosting] = []
                for p in postings:
                    title = p.get("name", "")
                    job_id = p.get("id", "")
                    dept = p.get("department", {}).get("label", "")
                    
                    desc = ""
                    if job_id:
                        try:
                            # Fetch job details
                            detail_url = f"https://api.smartrecruiters.com/v1/companies/{s}/postings/{job_id}"
                            detail_data = await self._fetcher.fetch_json(detail_url)
                            desc_sections = []
                            for section in ["jobDescription", "qualifications", "additionalInformation"]:
                                sec_data = detail_data.get(section, {})
                                if sec_data.get("value"):
                                    desc_sections.append(sec_data.get("value"))
                            desc = self._clean(" ".join(desc_sections))
                        except Exception:
                            pass
                            
                    if not desc:
                        desc = f"Department: {dept}. Location: {p.get('location', {}).get('city', '')}"
                        
                    raw_text = f"{title} {dept} {desc}".strip()
                    source_url = f"https://jobs.smartrecruiters.com/{s}/{job_id}" if job_id else url
                    
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=source_url,
                            source_type="smartrecruiters",
                        ))
                return results
            except Exception as exc:
                _log.debug("smartrecruiters_attempt_failed", slug=s, error=str(exc))
                continue
        return []
