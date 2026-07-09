"""detectors/ats/icims.py — iCIMS job board scraper."""
from __future__ import annotations

import re
from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.icims")


class IcimsScraper(BaseATSScraper):
    """
    Scrapes job listings from iCIMS public HTML portal.
    URL: https://{slug}.icims.com/jobs/search?pr=0&in_iframe=1
    """
    ATS_NAME = "iCIMS"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://{s}.icims.com/jobs/search?pr=0&in_iframe=1"
            try:
                result = await self._fetcher.fetch(url, check_robots=False)
                if not result.ok:
                    continue
                
                body = result.body
                if "icims.com" not in body.lower() and "container" not in body.lower():
                    continue
                
                # Extract job titles and detail links using regex
                # Example: <a href="https://slug.icims.com/jobs/1234/job" class="iCIMS_Anchor">Title</a>
                matches = re.findall(
                    r'href=["\'](https://[^"\']*?icims\.com/jobs/\d+/[^"\']*)["\'][^>]*?class=["\']iCIMS_Anchor["\'][^>]*>(.*?)</a>',
                    body,
                    re.IGNORECASE | re.DOTALL
                )
                
                results: list[RawJobPosting] = []
                for link, title_raw in matches:
                    title = self._clean(title_raw)
                    
                    # Fetch job details page
                    desc = ""
                    try:
                        detail_res = await self._fetcher.fetch(link, check_robots=False)
                        if detail_res.ok:
                            desc = self._clean(detail_res.body)[:3000]
                    except Exception:
                        pass
                        
                    raw_text = f"{title} {desc}".strip()
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=link,
                            source_type="icims",
                        ))
                return results
            except Exception as exc:
                _log.debug("icims_attempt_failed", slug=s, error=str(exc))
                continue
        return []
