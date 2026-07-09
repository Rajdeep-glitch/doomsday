"""detectors/ats/personio.py — Personio job board scraper."""
from __future__ import annotations

import re
from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.personio")


class PersonioScraper(BaseATSScraper):
    """
    Scrapes job listings from Personio's standardized XML feed.
    URLs:
      - https://{slug}.personio.de/xml
      - https://{slug}.personio.com/xml
    """
    ATS_NAME = "Personio"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        domains = ["de", "com"]
        
        for s in slugs_to_try:
            for d in domains:
                url = f"https://{s}.personio.{d}/xml"
                try:
                    result = await self._fetcher.fetch(url, check_robots=False)
                    if not result.ok or "<position>" not in result.body:
                        continue
                    
                    positions = re.findall(r"<position>(.*?)</position>", result.body, re.DOTALL)
                    results: list[RawJobPosting] = []
                    
                    for pos in positions:
                        id_match = re.search(r"<id>(.*?)</id>", pos, re.DOTALL)
                        name_match = re.search(r"<name>(.*?)</name>", pos, re.DOTALL)
                        desc_match = re.findall(r"<value>(.*?)</value>", pos, re.DOTALL)
                        
                        title = name_match.group(1).replace("<![CDATA[", "").replace("]]>", "").strip() if name_match else ""
                        pos_id = id_match.group(1).strip() if id_match else ""
                        
                        desc_parts = [self._clean(part.replace("<![CDATA[", "").replace("]]>", "")) for part in desc_match]
                        desc = " ".join(desc_parts).strip()
                        
                        raw_text = f"{title} {desc}".strip()
                        source_url = f"https://{s}.personio.{d}/job/{pos_id}" if pos_id else url
                        
                        if title and raw_text:
                            results.append(RawJobPosting(
                                title=title,
                                raw_text=raw_text,
                                source_url=source_url,
                                source_type="personio",
                            ))
                    return results
                except Exception as exc:
                    _log.debug("personio_attempt_failed", slug=s, tld=d, error=str(exc))
                    continue
        return []
