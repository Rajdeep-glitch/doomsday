"""detectors/ats/career_page.py — Generic career page scraper."""
from __future__ import annotations

import re

from detectors.ats.base import BaseATSScraper
from domain.schemas import RawJobPosting
from monitoring.logger import get_logger

_log = get_logger("ats.career_page")

# Common career page URL patterns to probe
_CAREER_PATHS = [
    "/careers", "/jobs", "/careers/", "/jobs/",
    "/about/careers", "/company/careers", "/work-with-us",
    "/join-us", "/openings", "/positions",
]

# Job listing link patterns
_JOB_LINK_RE = re.compile(
    r'href=["\']([^"\']*(?:job|career|position|opening|role|vacanc)[^"\']*)["\']',
    re.IGNORECASE,
)

# Common ATS redirect patterns to detect which ATS they use
_ATS_PATTERNS = {
    "greenhouse.io":    "Greenhouse",
    "lever.co":         "Lever",
    "ashbyhq.com":      "Ashby",
    "workable.com":     "Workable",
    "teamtailor.com":   "Teamtailor",
    "personio.com":     "Personio",
    "smartrecruiters.com": "SmartRecruiters",
    "bamboohr.com":     "BambooHR",
    "myworkdayjobs.com":"Workday",
    "icims.com":        "iCIMS",
    "jobvite.com":      "Jobvite",
}


class CareerPageScraper(BaseATSScraper):
    """
    Scrapes the company's own career/jobs page.
    Probes common paths, extracts job titles and descriptions.
    Also detects which ATS the career page redirects to.
    """
    ATS_NAME = "CareerPage"

    async def _scrape(self, domain: str, company_name: str | None) -> list[RawJobPosting]:
        results: list[RawJobPosting] = []

        for path in _CAREER_PATHS:
            url = f"https://{domain}{path}"
            try:
                fetch = await self._fetcher.fetch(url, check_robots=True)
                if not fetch.ok:
                    continue

                body = fetch.body
                final_url = fetch.redirected_to or url

                # ATS redirect detection
                for pattern, ats_name in _ATS_PATTERNS.items():
                    if pattern in final_url.lower() or pattern in body.lower()[:2000]:
                        # Try to extract the slug and run the specialized scraper
                        slug = _extract_slug_for_ats(ats_name, final_url, body)
                        if slug:
                            from config.registries import ats_registry
                            # Key matches the lower-cased registry key e.g. "greenhouse", "lever", etc.
                            scraper = ats_registry.get(ats_name.lower())
                            if scraper:
                                _log.info("triggering_specialized_scraper_from_career_redirect", ats=ats_name, slug=slug)
                                try:
                                    ats_posts = await scraper.scrape(slug + ".com", company_name)
                                    if ats_posts:
                                        return ats_posts
                                except Exception as exc:
                                    _log.debug("triggered_ats_scraper_failed", error=str(exc))
                                    
                        results.append(RawJobPosting(
                            title=f"Career page uses {ats_name}",
                            raw_text=f"This company uses {ats_name} as their ATS. Career page: {final_url}",
                            source_url=final_url,
                            source_type="career_page",
                        ))
                        return results  # Found ATS — don't also scrape the page

                # Extract job links
                job_links = set(re.findall(_JOB_LINK_RE, body))
                for href in list(job_links)[:20]:
                    job_url = href if href.startswith("http") else f"https://{domain}{href}"
                    try:
                        job_fetch = await self._fetcher.fetch(job_url, check_robots=True)
                        if not job_fetch.ok:
                            continue

                        # Extract title from page title or h1
                        title_match = re.search(r"<title[^>]*>([^<]+)</title>", job_fetch.body, re.IGNORECASE)
                        h1_match = re.search(r"<h1[^>]*>([^<]+)</h1>", job_fetch.body, re.IGNORECASE)
                        title = (
                            (title_match.group(1) if title_match else "")
                            or (h1_match.group(1) if h1_match else "")
                        )
                        title = self._clean(title)[:120]

                        raw_text = self._clean(job_fetch.body)[:4000]

                        if title and len(raw_text) > 100:
                            results.append(RawJobPosting(
                                title=title, raw_text=raw_text,
                                source_url=job_url, source_type="career_page",
                            ))
                    except Exception:
                        continue

                if results:
                    break  # Found a working career page
            except Exception:
                continue

        return results[:50]  # cap


def _extract_slug_for_ats(ats_name: str, url: str, body: str) -> str | None:
    url_lower = url.lower()
    if ats_name == "Greenhouse":
        m = re.search(r"greenhouse\.io/(?:boards|careers)/([^/\?]+)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Lever":
        m = re.search(r"lever\.co/([^/\?]+)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Ashby":
        m = re.search(r"ashbyhq.com/([^/\?]+)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Workable":
        m = re.search(r"apply\.workable\.com/([^/\?]+)", url_lower)
        if m: return m.group(1)
        m = re.search(r"([^/\.]+)\.workable\.com", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Teamtailor":
        m = re.search(r"([^/\.]+)\.teamtailor\.com", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Personio":
        m = re.search(r"([^/\.]+)\.personio\.(?:de|com)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "SmartRecruiters":
        m = re.search(r"smartrecruiters\.com/([^/\?]+)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "BambooHR":
        m = re.search(r"([^/\.]+)\.bamboohr\.com", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Workday":
        m = re.search(r"([^/\.]+)\.myworkdayjobs\.com", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Recruitee":
        m = re.search(r"([^/\.]+)\.recruitee\.com", url_lower)
        return m.group(1) if m else None
    elif ats_name == "Jobvite":
        m = re.search(r"c=([^&\s]+)", url_lower)
        return m.group(1) if m else None
    elif ats_name == "iCIMS":
        m = re.search(r"([^/\.]+)\.icims\.com", url_lower)
        return m.group(1) if m else None
    return None
