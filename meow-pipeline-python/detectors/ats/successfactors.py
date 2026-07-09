"""detectors/ats/successfactors.py — SAP SuccessFactors job board scraper."""
from __future__ import annotations

import xml.etree.ElementTree as ET
from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.successfactors")


class SuccessFactorsScraper(BaseATSScraper):
    """
    Scrapes job listings from SAP SuccessFactors public RSS feeds.
    URL: https://{host}/career?company={slug}&feed=rss
    """
    ATS_NAME = "SuccessFactors"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        # Try both the domain slug and company name
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        hosts = [
            "career5.successfactors.eu",
            "career4.successfactors.com",
            "career8.successfactors.com",
            "career2.successfactors.eu",
            "career10.successfactors.com"
        ]
        
        for s in slugs_to_try:
            for host in hosts:
                url = f"https://{host}/career?company={s}&feed=rss"
                try:
                    result = await self._fetcher.fetch(url, check_robots=False)
                    if not result.ok:
                        continue
                    
                    # Parse RSS XML
                    root = ET.fromstring(result.body)
                    channel = root.find("channel")
                    if channel is None:
                        continue
                        
                    items = channel.findall("item")
                    if not items:
                        continue
                        
                    results: list[RawJobPosting] = []
                    for item in items:
                        title_el = item.find("title")
                        link_el = item.find("link")
                        desc_el = item.find("description")
                        
                        title = title_el.text if title_el is not None else ""
                        link = link_el.text if link_el is not None else url
                        desc = desc_el.text if desc_el is not None else ""
                        
                        cleaned_desc = self._clean(desc)
                        raw_text = f"{title} {cleaned_desc}".strip()
                        
                        if title and raw_text:
                            results.append(RawJobPosting(
                                title=title,
                                raw_text=raw_text,
                                source_url=link,
                                source_type="successfactors",
                            ))
                    if results:
                        return results
                except Exception as exc:
                    _log.debug("successfactors_attempt_failed", slug=s, host=host, error=str(exc))
                    continue
        return []
