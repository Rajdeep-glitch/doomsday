"""
detectors/dns.py
----------------
DNS-based technology detector.
Checks MX, TXT, and CNAME records for known ATS and infrastructure signatures.

Ported from meow-pipeline/src/sources/dnsLookup.ts
"""
from __future__ import annotations

import asyncio
from typing import Any

import dns.asyncresolver
import dns.exception

from core.interfaces import BaseDirectDetector
from domain.context import PipelineContext
from monitoring.logger import get_logger

_log = get_logger("detectors.dns")

# (pattern_substring, technology, category, confidence)
# MX record patterns
MX_RULES: list[tuple[str, str, str, int]] = [
    ("greenhouse.io",       "Greenhouse",       "ATS",           90),
    ("lever.co",            "Lever",            "ATS",           90),
    ("ashbyhq.com",         "Ashby",            "ATS",           90),
    ("workable.com",        "Workable",         "ATS",           90),
    ("teamtailor.com",      "Teamtailor",       "ATS",           90),
    ("personio.com",        "Personio",         "ATS",           90),
    ("smartrecruiters.com", "SmartRecruiters",  "ATS",           90),
    ("bamboohr.com",        "BambooHR",         "ATS",           90),
    ("workday.com",         "Workday",          "ATS",           90),
    ("icims.com",           "iCIMS",            "ATS",           90),
    ("jobvite.com",         "Jobvite",          "ATS",           90),
    ("google.com",          "Google Workspace", "Productivity",  85),
    ("googlemail.com",      "Google Workspace", "Productivity",  85),
    ("outlook.com",         "Microsoft 365",    "Productivity",  85),
    ("protection.outlook",  "Microsoft 365",    "Productivity",  85),
    ("mailgun.org",         "Mailgun",          "Email",         85),
    ("sendgrid.net",        "SendGrid",         "Email",         85),
    ("amazonses.com",       "AWS SES",          "Email",         85),
    ("mailchimp.com",       "Mailchimp",        "Email",         85),
    ("postmarkapp.com",     "Postmark",         "Email",         85),
    ("zendesk.com",         "Zendesk",          "CRM",           85),
]

# TXT record patterns
TXT_RULES: list[tuple[str, str, str, int]] = [
    ("v=spf1",              "_spf_check",       "_internal",      0),   # used internally
    ("google-site-verification", "Google Workspace", "Productivity", 75),
    ("MS=ms",               "Microsoft 365",    "Productivity",  75),
    ("atlassian-domain-verification", "Atlassian", "Productivity", 80),
    ("stripe-verification", "Stripe",           "Payments",      80),
    ("notion-domain-verification", "Notion",    "Productivity",  80),
    ("greenhouse-domain",   "Greenhouse",       "ATS",           85),
    ("zoom-domain-verification", "Zoom",        "Communication", 80),
    ("sendgrid.net",        "SendGrid",         "Email",         80),
    ("mailgun.org",         "Mailgun",          "Email",         80),
    ("_amazonses",          "AWS SES",          "Email",         80),
    ("klaviyo-site-verification", "Klaviyo",    "Marketing",     80),
    ("shopify-verification","Shopify",          "E-Commerce",    85),
    ("ahrefs-site-verification", "Ahrefs",      "SEO",           75),
    ("facebook-domain-verification", "Meta",    "Marketing",     75),
    ("hubspot-developer-verification", "HubSpot", "CRM",         80),
    ("intercom-domain-verification", "Intercom", "CRM",          80),
    ("docusign=",           "DocuSign",         "Legal",         80),
]

# SPF-embedded service patterns (inside TXT v=spf1 records)
SPF_RULES: list[tuple[str, str, str, int]] = [
    ("include:sendgrid.net",    "SendGrid",     "Email",    80),
    ("include:mailgun.org",     "Mailgun",      "Email",    80),
    ("include:_spf.google.com", "Google Workspace", "Productivity", 80),
    ("include:spf.protection.outlook.com", "Microsoft 365", "Productivity", 80),
    ("include:servers.mcsv.net","Mailchimp",   "Email",    80),
    ("include:pm.mtasv.net",    "Postmark",    "Email",    80),
    ("include:_spf.salesforce.com", "Salesforce", "CRM",   80),
    ("include:_spf.hubspot.com","HubSpot",     "CRM",      80),
    ("include:spf.klaviyo.com", "Klaviyo",     "Marketing",80),
    ("include:amazonses.com",   "AWS SES",     "Email",    80),
]


def _evidence(record_type: str, value: str, domain: str) -> dict[str, Any]:
    snippet = value[:200]
    return {
        "source": f"DNS {record_type}",
        "url": f"dns://{domain}",
        "snippet": snippet,
    }


class DNSDetector(BaseDirectDetector):
    """
    Resolves DNS MX and TXT records and maps them to known technology signatures.
    Completely I/O-based — does not inspect web content.
    """

    def __init__(self, resolver: dns.asyncresolver.Resolver) -> None:
        self._resolver = resolver

    async def detect(self, domain: str, ctx: PipelineContext) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        ctx.metrics.dns_lookups += 1

        mx_records = await self._resolve(domain, "MX")
        txt_records = await self._resolve(domain, "TXT")

        # MX scan
        for mx in mx_records:
            mx_lower = mx.lower()
            for (pattern, tech, cat, conf) in MX_RULES:
                if pattern in mx_lower:
                    results.append({
                        "technology": tech,
                        "category": cat,
                        "confidence": conf,
                        "sourceType": "dns",
                        "evidence": [_evidence("MX", mx, domain)],
                    })
                    break

        # TXT + SPF scan
        for txt in txt_records:
            txt_lower = txt.lower()
            for (pattern, tech, cat, conf) in TXT_RULES:
                if pattern.lower() in txt_lower and tech != "_internal" and conf > 0:
                    results.append({
                        "technology": tech,
                        "category": cat,
                        "confidence": conf,
                        "sourceType": "dns",
                        "evidence": [_evidence("TXT", txt[:200], domain)],
                    })
            # SPF record — check embedded includes
            if "v=spf1" in txt_lower:
                for (pattern, tech, cat, conf) in SPF_RULES:
                    if pattern.lower() in txt_lower:
                        results.append({
                            "technology": tech,
                            "category": cat,
                            "confidence": conf,
                            "sourceType": "dns",
                            "evidence": [_evidence("TXT(SPF)", txt[:200], domain)],
                        })

        _log.debug("dns_scan_complete", domain=domain, found=len(results))
        return results

    async def _resolve(self, domain: str, rtype: str) -> list[str]:
        try:
            answers = await self._resolver.resolve(domain, rtype)
            if rtype == "TXT":
                return [
                    b"".join(r.strings).decode("utf-8", errors="replace")
                    for r in answers
                ]
            elif rtype == "MX":
                return [str(r.exchange).rstrip(".") for r in answers]
            return [str(r) for r in answers]
        except (dns.exception.DNSException, asyncio.TimeoutError, Exception):
            return []
