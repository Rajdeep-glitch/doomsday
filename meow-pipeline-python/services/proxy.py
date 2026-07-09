"""
services/proxy.py
------------------
Manages proxy lists, rotates proxies (residential/datacenter),
and generates randomized, consistent browser fingerprints (User-Agent, headers)
to evade anti-bot detection.
"""
from __future__ import annotations

import random
from typing import Any
from config.settings import Settings

# Modern User-Agents for Chrome, Safari, Firefox, Edge across Windows, macOS, Linux, iOS, Android
USER_AGENTS = [
    # Chrome on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    # Chrome on macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    # Safari on macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
    # Firefox on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0",
    # Firefox on macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:126.0) Gecko/20100101 Firefox/126.0",
    # Edge on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0",
    # Safari on iOS
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/605.1.15",
]

LANGUAGES = [
    "en-US,en;q=0.9",
    "en-GB,en;q=0.8,en-US;q=0.6",
    "de-DE,de;q=0.9,en-US;q=0.8,en;q=0.6",
    "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.6",
    "es-ES,es;q=0.9,en-US;q=0.8,en;q=0.6",
]


import time
from monitoring.logger import get_logger

_log = get_logger("services.proxy")


class ProxyManager:
    """Rotates proxies and generates natural request headers."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._proxies = list(settings.proxy_list)
        if settings.proxy_url and settings.proxy_url not in self._proxies:
            self._proxies.append(settings.proxy_url)
        self._index = 0
        self._failures: dict[str, int] = {}
        self._suspended: dict[str, float] = {}  # proxy_url -> resume_time

    def report_failure(self, proxy: str | None) -> None:
        """Report a network/timeout failure on a proxy."""
        if not proxy:
            return
        self._failures[proxy] = self._failures.get(proxy, 0) + 1
        consecutive_failures = self._failures[proxy]
        if consecutive_failures >= 3:
            suspend_duration = 300.0  # 5 minutes
            self._suspended[proxy] = time.time() + suspend_duration
            _log.warning(
                "proxy_suspended",
                proxy=proxy,
                consecutive_failures=consecutive_failures,
                duration_seconds=suspend_duration,
            )

    def report_success(self, proxy: str | None) -> None:
        """Reset failures when a proxy request succeeds."""
        if not proxy:
            return
        self._failures[proxy] = 0
        if proxy in self._suspended:
            del self._suspended[proxy]

    def get_proxy(self) -> str | None:
        """Get the next proxy URL, skipping suspended ones."""
        if not self._proxies:
            return None

        now = time.time()
        # Clean expired suspensions
        expired = [p for p, resume_time in self._suspended.items() if now >= resume_time]
        for p in expired:
            del self._suspended[p]
            self._failures[p] = 0

        # Find a non-suspended proxy
        for _ in range(len(self._proxies)):
            proxy = self._proxies[self._index]
            self._index = (self._index + 1) % len(self._proxies)
            if proxy not in self._suspended:
                return proxy

        _log.warn("all_proxies_suspended_falling_back_to_direct_request")
        return None

    @staticmethod
    def get_random_fingerprint() -> dict[str, str]:
        """Generate a consistent set of headers matching a random User-Agent."""
        ua = random.choice(USER_AGENTS)
        lang = random.choice(LANGUAGES)
        
        headers = {
            "User-Agent": ua,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": lang,
            "Accept-Encoding": "gzip, deflate, br",
            "Connection": "keep-alive",
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-User": "?1",
        }
        
        # Add basic client hints matching the User-Agent type
        if "Chrome" in ua:
            headers["Sec-Ch-Ua"] = '"Google Chrome";v="125", "Chromium";v="125", "Not.A/Brand";v="24"'
            headers["Sec-Ch-Ua-Mobile"] = "?1" if "iPhone" in ua or "Android" in ua else "?0"
            headers["Sec-Ch-Ua-Platform"] = '"iOS"' if "iPhone" in ua else ('"Android"' if "Android" in ua else ('"macOS"' if "Macintosh" in ua else '"Windows"'))
            
        return headers
