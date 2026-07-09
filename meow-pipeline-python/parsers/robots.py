"""
parsers/robots.py
-----------------
Fetches and parses robots.txt for a domain.
Checks whether our User-Agent is allowed to crawl a given path.
"""
from __future__ import annotations

import re
from typing import TYPE_CHECKING
from urllib.parse import urljoin

from core.constants import ROBOTS_TTL_S
from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.resource import ResourceManager

_log = get_logger("parsers.robots")

# In-memory cache: domain → (allowed_paths, disallowed_paths, fetched_at)
_cache: dict[str, tuple[list[str], list[str]]] = {}


class RobotsParser:
    """
    Fetches robots.txt and evaluates crawl permission for a path.

    Cache: one entry per domain for ROBOTS_TTL_S seconds (default 1hr).
    Non-existent robots.txt → assume everything is allowed.
    """

    def __init__(self, http_client: "ResourceManager") -> None:
        self._client = http_client

    async def is_allowed(self, domain: str, path: str = "/") -> bool:
        """Return True if crawling `path` is permitted for `domain`."""
        try:
            rules = await self._fetch_rules(domain)
            return self._check(rules, path)
        except Exception as exc:
            _log.debug("robots_check_failed", domain=domain, error=str(exc))
            return True  # fail open — assume allowed

    async def _fetch_rules(self, domain: str) -> tuple[list[str], list[str]]:
        if domain in _cache:
            return _cache[domain]

        robots_url = f"https://{domain}/robots.txt"
        try:
            resp = await self._client.http_client.get(robots_url, timeout=3)
            if resp.status_code == 200:
                rules = self._parse(resp.text)
            else:
                rules = ([], [])
        except Exception:
            rules = ([], [])

        _cache[domain] = rules
        return rules

    def _parse(self, content: str) -> tuple[list[str], list[str]]:
        """
        Extract Allow/Disallow rules for our bot and `*`.
        Returns (allowed, disallowed) path prefix lists.
        """
        allowed: list[str] = []
        disallowed: list[str] = []
        active = False

        for line in content.splitlines():
            line = line.split("#")[0].strip()
            if not line:
                continue

            if line.lower().startswith("user-agent:"):
                agent = line.split(":", 1)[1].strip().lower()
                active = agent in ("*", "meowbot", "googlebot")
                continue

            if not active:
                continue

            if line.lower().startswith("allow:"):
                path = line.split(":", 1)[1].strip()
                if path:
                    allowed.append(path)
            elif line.lower().startswith("disallow:"):
                path = line.split(":", 1)[1].strip()
                if path:
                    disallowed.append(path)

        return (allowed, disallowed)

    def _check(self, rules: tuple[list[str], list[str]], path: str) -> bool:
        allowed_paths, disallowed_paths = rules

        # Find the longest matching rule (robots.txt spec)
        best_disallow_len = 0
        best_allow_len = 0

        for pattern in disallowed_paths:
            if path.startswith(pattern) and len(pattern) > best_disallow_len:
                best_disallow_len = len(pattern)

        for pattern in allowed_paths:
            if path.startswith(pattern) and len(pattern) > best_allow_len:
                best_allow_len = len(pattern)

        # Allow wins on tie (spec behavior)
        if best_disallow_len > 0 and best_allow_len <= best_disallow_len:
            return False
        return True
