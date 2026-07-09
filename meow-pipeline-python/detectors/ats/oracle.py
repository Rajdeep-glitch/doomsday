"""detectors/ats/oracle.py — Oracle Recruiting (HCM Cloud) job board scraper."""
from __future__ import annotations

import json
from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.oracle")


class OracleRecruitingScraper(BaseATSScraper):
    """
    Scrapes job listings from Oracle Recruiting Cloud public candidate endpoints.
    URL: https://{slug}.fa.ext.oraclecloud.com/hcmRestApi/resources/latest/recruitingCandidateRequisitions?limit=20
    """
    ATS_NAME = "OracleRecruiting"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        # Try both the domain slug and company name
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://{s}.fa.ext.oraclecloud.com/hcmRestApi/resources/latest/recruitingCandidateRequisitions?limit=20"
            try:
                # HCM Candidates REST API allows anonymous GET calls
                result = await self._fetcher.fetch(url, check_robots=False)
                if not result.ok:
                    continue
                
                data = json.loads(result.body)
                items = data.get("items", []) if isinstance(data, dict) else []
                if not items:
                    continue
                    
                results: list[RawJobPosting] = []
                for item in items:
                    title = item.get("Title", "")
                    req_id = item.get("RequisitionId", "")
                    desc = self._clean(item.get("Description", "") or item.get("ShortDescription", ""))
                    
                    raw_text = f"{title} {desc}".strip()
                    job_id = item.get("Id", "")
                    
                    # Construct CX candidate experience preview URL
                    source_url = f"https://{s}.fa.ext.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/requisitions/preview/{job_id}" if job_id else url
                    
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=source_url,
                            source_type="oracle",
                        ))
                if results:
                    return results
            except Exception as exc:
                _log.debug("oracle_attempt_failed", slug=s, error=str(exc))
                continue
        return []
