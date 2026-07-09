"""
services/enrichment.py
-----------------------
Enriches a company with country and name data using a priority chain:
  1. ccTLD (instant, no network)
  2. UK Companies House
  3. France Sirene
  4. Swiss Zefix
  5. RDAP (WHOIS)
  6. IP Geolocation (rate-limited, last resort)

Name enrichment: fetches homepage and extracts og:site_name / <title>.
"""
from __future__ import annotations

import re
from typing import TYPE_CHECKING

from adapters import (
    CompaniesHouseAdapter, SireneAdapter, ZefixAdapter,
    RDAPAdapter, IPGeoAdapter, cctld_lookup,
)
from config.settings import Settings
from domain.schemas import CompanyDomain
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("services.enrichment")


class EnrichmentService:
    """
    Enriches a CompanyDomain record with country + name.
    Mutates the object in place and returns it.
    """

    def __init__(self, fetcher: "FetcherService", settings: Settings) -> None:
        self._fetcher = fetcher
        self._settings = settings
        self._ch = CompaniesHouseAdapter(fetcher)
        self._sirene = SireneAdapter(fetcher)
        self._zefix = ZefixAdapter(fetcher)
        self._rdap = RDAPAdapter(fetcher)
        self._ip_geo = IPGeoAdapter(fetcher)

    async def enrich(self, company: CompanyDomain) -> CompanyDomain:
        """Run country + name enrichment. Returns the mutated company."""
        domain = company.domain

        # ── Country ──────────────────────────────────────────────
        if not company.country:
            country, source = await self._resolve_country(domain, company.name)
            if country:
                company.country = country
                company.country_source = source
                _log.info("country_resolved", domain=domain, country=country, source=source)

        # ── Name ─────────────────────────────────────────────────
        if not company.name:
            name = await self._resolve_name(domain)
            if name:
                company.name = name
                _log.info("name_resolved", domain=domain, name=name)

        return company

    async def _resolve_country(
        self, domain: str, company_name: str | None
    ) -> tuple[str | None, str | None]:
        # 1. ccTLD (instant)
        cctld = cctld_lookup(domain)
        if cctld:
            return cctld, "cctld"

        # 2-4. Registry verification (only if we have a company name)
        if company_name and company_name.lower() not in ("", "not resolved"):
            for adapter, source_name in [
                (self._ch, "uk_companies_house"),
                (self._sirene, "france_sirene"),
                (self._zefix, "swiss_zefix"),
            ]:
                try:
                    result = await adapter.verify(company_name)  # type: ignore[union-attr]
                    if result:
                        return result["country"], result["source"]
                except Exception:
                    continue

        if not self._settings.enable_rdap:
            return None, None

        # 5. RDAP
        try:
            country = await self._rdap.lookup(domain)
            if country:
                return country, "whois"
        except Exception:
            pass

        if not self._settings.enable_ip_geo:
            return None, None

        # 6. IP Geo (last resort)
        try:
            country = await self._ip_geo.lookup(domain)
            if country:
                return country, "ip_geolocation"
        except Exception:
            pass

        return None, None

    async def _resolve_name(self, domain: str) -> str | None:
        for scheme in ("https", "http"):
            try:
                result = await self._fetcher.fetch(
                    f"{scheme}://{domain}",
                    check_robots=False,
                )
                if not result.ok:
                    continue

                body = result.body

                # og:site_name first
                og = re.search(
                    r'<meta\s+property=["\']og:site_name["\']\s+content=["\']([^"\']+)["\']',
                    body, re.IGNORECASE,
                )
                if og:
                    return self._clean_name(og.group(1), domain)

                # <title> fallback
                title = re.search(r"<title[^>]*>([^<]+)</title>", body, re.IGNORECASE)
                if title:
                    return self._clean_name(title.group(1), domain)
            except Exception:
                continue
        return None

    @staticmethod
    def _clean_name(raw: str, domain: str) -> str:
        raw = (
            raw.replace("&amp;", "&").replace("&lt;", "<")
               .replace("&gt;", ">").replace("&quot;", '"')
               .replace("&#39;", "'").strip()
        )
        parts = re.split(r"\s*[\-\|–—:]\s*", raw)
        domain_kw = domain.split(".")[0].lower()
        for part in parts:
            trimmed = part.strip()
            if trimmed.lower().find(domain_kw) != -1:
                cleaned = re.sub(
                    r"\b(Home|Official Site|Website|Homepage|Welcome|Online|App|SaaS|Software)\b",
                    "", trimmed, flags=re.IGNORECASE,
                ).strip()
                if cleaned:
                    return cleaned[:120]
        return (parts[0].strip() or raw)[:120]
