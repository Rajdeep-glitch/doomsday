"""
detectors/website.py
--------------------
HTTP header + HTML meta tag detector.
Inspects server response headers and the parsed HTML document for
technology fingerprints.

Ported from meow-pipeline/src/sources/httpHeaders.ts
"""
from __future__ import annotations

import re
from typing import Any

from core.interfaces import BaseDirectDetector
from domain.context import PipelineContext
from domain.schemas import FetchResult, ParsedDocument
from monitoring.logger import get_logger

_log = get_logger("detectors.website")


# (header_name, value_pattern, technology, category, confidence)
HEADER_RULES: list[tuple[str, str, str, str, int]] = [
    ("x-powered-by",    r"next\.js",          "Next.js",          "Frontend",       85),
    ("x-powered-by",    r"express",            "Express.js",       "Backend",        80),
    ("x-powered-by",    r"php",                "PHP",              "Language",       80),
    ("x-powered-by",    r"asp\.net",           "ASP.NET",          "Backend",        85),
    ("server",          r"cloudflare",         "Cloudflare",       "Cloud",          85),
    ("server",          r"awselb|amazonaws",   "AWS",              "Cloud",          85),
    ("server",          r"nginx",              "Nginx",            "Infrastructure", 75),
    ("server",          r"apache",             "Apache",           "Infrastructure", 75),
    ("server",          r"caddy",              "Caddy",            "Infrastructure", 80),
    ("server",          r"vercel",             "Vercel",           "Cloud",          85),
    ("x-vercel-id",     r".",                  "Vercel",           "Cloud",          90),
    ("x-amz-cf-id",     r".",                  "AWS CloudFront",   "Cloud",          90),
    ("cf-ray",          r".",                  "Cloudflare",       "Cloud",          90),
    ("x-github-request-id", r".",              "GitHub Pages",     "Cloud",          85),
    ("x-shopify-stage", r".",                  "Shopify",          "E-Commerce",     90),
    ("x-shopid",        r".",                  "Shopify",          "E-Commerce",     90),
    ("x-wix-request-id",r".",                  "Wix",              "CMS",            90),
    ("x-wordpress-active-installs", r".",      "WordPress",        "CMS",            90),
    ("x-ghost-cache-status", r".",             "Ghost",            "CMS",            90),
    ("x-drupal-cache",  r".",                  "Drupal",           "CMS",            90),
    ("strict-transport-security", r".",        "_hsts",            "_internal",       0),
    ("content-security-policy", r"greenhouse\.io", "Greenhouse",  "ATS",            85),
    ("content-security-policy", r"lever\.co",      "Lever",        "ATS",            85),
    ("content-security-policy", r"ashbyhq\.com",   "Ashby",        "ATS",            85),
    ("content-security-policy", r"workable\.com",  "Workable",     "ATS",            85),
    ("content-security-policy", r"stripe\.com",    "Stripe",       "Payments",       80),
    ("content-security-policy", r"sentry\.io",     "Sentry",       "Observability",  80),
    ("content-security-policy", r"analytics\.google\.com", "Google Analytics", "Analytics", 80),
    ("content-security-policy", r"datadoghq\.com", "Datadog",      "Observability",  80),
    ("content-security-policy", r"intercom\.com",  "Intercom",     "CRM",            80),
    ("content-security-policy", r"segment\.io|cdn\.segment\.com", "Segment", "Analytics", 80),
    ("content-security-policy", r"hotjar\.com",    "Hotjar",       "Analytics",      80),
]

# (pattern_in_url_or_text, technology, category, confidence)
SCRIPT_SRC_RULES: list[tuple[str, str, str, int]] = [
    (r"greenhouse\.io",     "Greenhouse",       "ATS",           90),
    (r"lever\.co",          "Lever",            "ATS",           90),
    (r"ashbyhq\.com",       "Ashby",            "ATS",           90),
    (r"workable\.com",      "Workable",         "ATS",           90),
    (r"stripe\.com",        "Stripe",           "Payments",      85),
    (r"js\.stripe\.com",    "Stripe",           "Payments",      90),
    (r"paypal\.com",        "PayPal",           "Payments",      85),
    (r"cdn\.segment\.com",  "Segment",          "Analytics",     85),
    (r"cdn\.amplitude\.com","Amplitude",        "Analytics",     85),
    (r"static\.hotjar\.com","Hotjar",           "Analytics",     85),
    (r"googletagmanager\.com", "Google Tag Manager", "Analytics", 85),
    (r"intercomcdn\.com|widget\.intercom\.io", "Intercom", "CRM", 85),
    (r"sentry-cdn\.com|browser\.sentry-cdn", "Sentry", "Observability", 85),
    (r"cdn\.userflow\.com", "Userflow",         "Product",       85),
    (r"cdn\.pendo\.io",     "Pendo",            "Product",       85),
    (r"logrocket\.com",     "LogRocket",        "Observability", 85),
    (r"fullstory\.com",     "FullStory",        "Analytics",     85),
    (r"heapanalytics\.com", "Heap",             "Analytics",     85),
    (r"cdn\.mxpnl\.com",    "Mixpanel",         "Analytics",     85),
    (r"posthog\.com",       "PostHog",          "Analytics",     85),
    (r"js\.chargebee\.com", "Chargebee",        "Payments",      85),
    (r"cdn\.paddle\.com",   "Paddle",           "Payments",      85),
    (r"js\.recurly\.com",   "Recurly",          "Payments",      85),
    (r"vercel\.live",       "Vercel",           "Cloud",         80),
]

# Generator meta tag patterns
GENERATOR_RULES: list[tuple[str, str, str, int]] = [
    (r"wordpress",  "WordPress", "CMS",     90),
    (r"drupal",     "Drupal",    "CMS",     90),
    (r"ghost",      "Ghost",     "CMS",     90),
    (r"joomla",     "Joomla",    "CMS",     90),
    (r"squarespace","Squarespace","CMS",    90),
    (r"wix\.com",   "Wix",       "CMS",     90),
    (r"webflow",    "Webflow",   "CMS",     90),
    (r"shopify",    "Shopify",   "E-Commerce", 90),
    (r"next\.js",   "Next.js",   "Frontend", 85),
    (r"gatsby",     "Gatsby",    "Frontend", 85),
    (r"hugo",       "Hugo",      "CMS",     85),
    (r"jekyll",     "Jekyll",    "CMS",     85),
]


def _evidence(signal: str, value: str, url: str) -> dict[str, Any]:
    return {"source": signal, "url": url, "snippet": value[:200]}


class WebsiteDetector(BaseDirectDetector):
    """
    Detects technologies from HTTP response headers, script src URLs,
    and HTML meta generator tags.
    """

    async def detect(self, domain: str, ctx: PipelineContext) -> list[dict[str, Any]]:
        from services.fetcher import FetcherService
        from parsers.html import HTMLParser
        from services.resource import ResourceManager

        results: list[dict[str, Any]] = []
        url = f"https://{domain}"

        # Use the fetcher from context's resource manager
        # (injected by the DetectorService)
        fetcher: FetcherService = ctx._fetcher  # type: ignore[attr-defined]
        parser = HTMLParser()

        try:
            fetch_result = await fetcher.fetch(url, check_robots=False)
            if not fetch_result.ok and fetch_result.status_code == 0:
                # Try HTTP
                fetch_result = await fetcher.fetch(
                    f"http://{domain}", check_robots=False
                )
        except Exception as exc:
            _log.debug("website_fetch_failed", domain=domain, error=str(exc))
            return []

        ctx.metrics.http_requests += 1

        # Parse HTML
        try:
            parse_result = await parser.parse(fetch_result)
            doc = parse_result.document
        except Exception:
            doc = None

        # 1. Header rules
        headers = fetch_result.headers
        for (header, pattern, tech, cat, conf) in HEADER_RULES:
            val = headers.get(header.lower(), "")
            if val and tech != "_internal" and re.search(pattern, val, re.IGNORECASE):
                results.append({
                    "technology": tech, "category": cat,
                    "confidence": conf, "sourceType": "website",
                    "evidence": [_evidence(f"HTTP Header ({header})", val, url)],
                })

        if doc:
            # 2. Script src rules
            all_scripts = doc.scripts + [
                s for s in doc.inline_scripts
                if any(r in s.lower() for r in ["src=", "http"])
            ]
            for script_url in doc.scripts:
                for (pattern, tech, cat, conf) in SCRIPT_SRC_RULES:
                    if re.search(pattern, script_url, re.IGNORECASE):
                        results.append({
                            "technology": tech, "category": cat,
                            "confidence": conf, "sourceType": "website",
                            "evidence": [_evidence("Script src", script_url, url)],
                        })
                        break

            # 3. Meta generator
            if doc.meta_generator:
                for (pattern, tech, cat, conf) in GENERATOR_RULES:
                    if re.search(pattern, doc.meta_generator, re.IGNORECASE):
                        results.append({
                            "technology": tech, "category": cat,
                            "confidence": conf, "sourceType": "website",
                            "evidence": [_evidence("Meta Generator", doc.meta_generator, url)],
                        })

        # Deduplicate by technology name (keep highest confidence)
        seen: dict[str, dict[str, Any]] = {}
        for r in results:
            t = r["technology"]
            if t not in seen or r["confidence"] > seen[t]["confidence"]:
                seen[t] = r
        results = list(seen.values())

        _log.debug("website_scan_complete", domain=domain, found=len(results))
        return results
