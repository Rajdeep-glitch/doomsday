"""detectors/ats/teamtailor.py — Teamtailor job board scraper."""
from __future__ import annotations

import re
from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.teamtailor")


class TeamtailorScraper(BaseATSScraper):
    """
    Scrapes job listings from Teamtailor's public RSS feed.
    URL: https://{slug}.teamtailor.com/jobs.rss
    """
    ATS_NAME = "Teamtailor"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        slug = domain.split(".")[0].lower()
        
        slugs_to_try = [slug]
        if company_name:
            c_slug = company_name.lower().replace(" ", "").replace("-", "")
            if c_slug != slug:
                slugs_to_try.append(c_slug)
                
        for s in slugs_to_try:
            url = f"https://{s}.teamtailor.com/jobs.rss"
            try:
                result = await self._fetcher.fetch(url, check_robots=False)
                if not result.ok or "<item>" not in result.body:
                    continue
                
                # Extract XML items
                items = re.findall(r"<item>(.*?)</item>", result.body, re.DOTALL)
                results: list[RawJobPosting] = []
                
                for item in items:
                    title_match = re.search(r"<title>(.*?)</title>", item, re.DOTALL)
                    link_match = re.search(r"<link>(.*?)</link>", item, re.DOTALL)
                    desc_match = re.search(r"<description>(.*?)</description>", item, re.DOTALL)
                    
                    title = title_match.group(1).strip() if title_match else ""
                    # Unescape XML CDATA/entities in title
                    title = title.replace("<![CDATA[", "").replace("]]>", "").strip()
                    
                    link = link_match.group(1).strip() if link_match else url
                    
                    desc = desc_match.group(1).strip() if desc_match else ""
                    desc = desc.replace("<![CDATA[", "").replace("]]>", "")
                    desc = self._clean(desc)
                    
                    raw_text = f"{title} {desc}".strip()
                    if title and raw_text:
                        results.append(RawJobPosting(
                            title=title,
                            raw_text=raw_text,
                            source_url=link,
                            source_type="teamtailor",
                        ))
                return results
            except Exception as exc:
                _log.debug("teamtailor_attempt_failed", slug=s, error=str(exc))
                continue
        return []
