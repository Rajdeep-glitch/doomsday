"""
adapters/ip_geo.py
------------------
IP geolocation via ip-api.com (free tier: ~45 req/min).
Used as a last-resort fallback for country enrichment.
Filters out CDN edge servers and cloud hosting data centers to avoid inaccurate geolocations.
"""
from __future__ import annotations

import asyncio
import socket
import time
from typing import TYPE_CHECKING

from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("adapters.ip_geo")

_IP_API_DELAY = 1.5  # 1.5s between calls = ~40/min, safely below 45/min limit
_last_call_time: float = 0.0
_call_lock = asyncio.Lock()

# Keywords to detect CDN and cloud hosting networks
_CDN_HOSTING_KEYWORDS = frozenset([
    "cloudflare", "fastly", "akamai", "amazon", "cloudfront", "aws",
    "google llc", "google cloud", "gcp", "microsoft", "azure", "windows live",
    "digitalocean", "hetzner", "ovh", "linode", "leaseweb", "sucuri",
    "imperva", "stackpath", "keycdn", "limelight", "alibaba", "oracle",
])


class IPGeoAdapter:
    """Resolves domain → IP → country via ip-api.com, avoiding CDN edge coordinates."""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def lookup(self, domain: str) -> str | None:
        # 1. DNS resolve to IP
        try:
            loop = asyncio.get_event_loop()
            infos = await loop.getaddrinfo(domain, None, type=socket.SOCK_STREAM)
            ip = infos[0][4][0] if infos else None
            if not ip:
                return None
        except OSError:
            return None

        # 2. Rate-limit global across all calls
        global _last_call_time
        async with _call_lock:
            elapsed = time.monotonic() - _last_call_time
            if elapsed < _IP_API_DELAY:
                await asyncio.sleep(_IP_API_DELAY - elapsed)
            _last_call_time = time.monotonic()

        # 3. Geolocate with ISP and Org information
        try:
            data = await self._fetcher.fetch_json(
                f"http://ip-api.com/json/{ip}?fields=country,status,isp,org,as",
                check_robots=False,
            )
            if not isinstance(data, dict) or data.get("status") != "success":
                return None

            # Detect if IP belongs to a CDN or cloud provider
            isp = str(data.get("isp") or "").lower()
            org = str(data.get("org") or "").lower()
            asn = str(data.get("as") or "").lower()

            for kw in _CDN_HOSTING_KEYWORDS:
                if kw in isp or kw in org or kw in asn:
                    _log.info(
                        "ip_geo_skipped_cdn_detected",
                        domain=domain,
                        ip=ip,
                        isp=data.get("isp"),
                        org=data.get("org"),
                    )
                    return None

            return data.get("country")
        except Exception as exc:
            _log.debug("ip_geo_failed", domain=domain, ip=ip, error=str(exc))
        return None
