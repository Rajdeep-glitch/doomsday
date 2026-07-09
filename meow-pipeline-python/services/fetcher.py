"""
services/fetcher.py
-------------------
Async HTTP fetcher with:
  - Proxy rotation (residential/datacenter)
  - Random User-Agent and header rotation (organic browser fingerprints)
  - Playwright integration for headless browser rendering fallback
  - SSRF protection (private IP guard)
  - robots.txt respect
  - Per-domain rate limiting with random jitter
  - Automatic retry (tenacity, exponential backoff)
  - Response body size cap
  - Redirect following
"""
from __future__ import annotations

import asyncio
import ipaddress
import random
import socket
import time
from typing import Any

import httpx
from tenacity import (
    AsyncRetrying,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from config.exceptions import (
    DNSError,
    FetchError,
    ResponseTooLargeError,
    RobotsBlockedError,
    SSRFBlockedError,
)
from config.settings import Settings
from core.constants import (
    MAX_RESPONSE_BYTES,
    MIN_DELAY_MS,
    MAX_JITTER_MS,
    PRIVATE_IP_RANGES,
)
from core.interfaces import BaseFetcher
from domain.schemas import FetchResult
from monitoring.logger import get_logger
from parsers.robots import RobotsParser

_log = get_logger("fetcher")

# Per-domain last-request timestamps for rate limiting
_domain_last_request: dict[str, float] = {}
_domain_lock: dict[str, asyncio.Lock] = {}


def _get_domain_lock(domain: str) -> asyncio.Lock:
    if domain not in _domain_lock:
        _domain_lock[domain] = asyncio.Lock()
    return _domain_lock[domain]


def _is_private_ip(ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip)
        return (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_multicast
            or addr.is_reserved
        )
    except ValueError:
        return False


async def _ssrf_check(domain: str) -> None:
    """Resolve domain and reject private/loopback IPs (SSRF guard)."""
    try:
        loop = asyncio.get_event_loop()
        infos = await loop.getaddrinfo(domain, None, type=socket.SOCK_STREAM)
        for *_, sockaddr in infos:
            ip = str(sockaddr[0])
            if _is_private_ip(ip):
                raise SSRFBlockedError(domain, ip)
    except SSRFBlockedError:
        raise
    except OSError as exc:
        raise DNSError(domain, str(exc))


async def _rate_limit(domain: str, min_ms: int, max_jitter_ms: int) -> None:
    """Enforce per-domain minimum delay with jitter."""
    lock = _get_domain_lock(domain)
    async with lock:
        last = _domain_last_request.get(domain, 0.0)
        elapsed_ms = (time.monotonic() - last) * 1000
        delay_ms = min_ms + random.randint(0, max_jitter_ms)
        remaining = delay_ms - elapsed_ms
        if remaining > 0:
            await asyncio.sleep(remaining / 1000)
        _domain_last_request[domain] = time.monotonic()


class FetcherService(BaseFetcher):
    """
    Production async HTTP fetcher.
    Uses shared resources from ResourceManager and rotates proxy settings.
    """

    def __init__(
        self,
        resource_manager: Any,
        settings: Settings,
        robots: RobotsParser | None = None,
    ) -> None:
        self._resource_manager = resource_manager
        self._client = resource_manager.http_client
        self._settings = settings
        self._robots = robots
        self._browser = resource_manager.browser
        self._proxy_manager = resource_manager.proxy_manager

    async def fetch(
        self,
        url: str,
        method: str = "GET",
        check_robots: bool = True,
        force_playwright: bool = False,
        **kwargs: Any,
    ) -> FetchResult:
        """
        Fetch a URL with full safety pipeline:
        SSRF check → robots check → rate limit → Proxy & Header Rotation → HTTP request (with Playwright fallback) → size guard.
        """
        from urllib.parse import urlparse
        parsed = urlparse(url)
        domain = parsed.netloc or url.split("/")[0]
        path = parsed.path or "/"

        # 1. SSRF check
        await _ssrf_check(domain)

        # 2. Robots check
        if check_robots and self._robots:
            allowed = await self._robots.is_allowed(domain, path)
            if not allowed:
                raise RobotsBlockedError(domain, path)

        # 3. Rate limit
        await _rate_limit(domain, self._settings.min_delay_ms, self._settings.max_jitter_ms)

        # 4. Determine Proxy & Headers
        proxy = self._proxy_manager.get_proxy()
        headers = self._proxy_manager.get_random_fingerprint()
        
        # Override headers with kwargs if provided
        if "headers" in kwargs:
            headers.update(kwargs.pop("headers"))

        start = time.monotonic()

        # 5. Playwright Force Render
        if force_playwright:
            if self._browser:
                return await self._fetch_via_playwright(url, proxy, headers)
            else:
                _log.warn("playwright_force_requested_but_browser_missing", url=url)

        # 6. HTTP request (using HTTPX)
        resp = None
        last_exc: Exception | None = None

        try:
            # If using a proxy, construct an isolated client to prevent connection pollution
            if proxy:
                try:
                    async with httpx.AsyncClient(proxies=proxy, http2=True, follow_redirects=True) as client:
                        async for attempt in AsyncRetrying(
                            stop=stop_after_attempt(3),
                            wait=wait_exponential(multiplier=1, min=1, max=8),
                            retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
                            reraise=True,
                        ):
                            with attempt:
                                resp = await client.request(
                                    method=method,
                                    url=url,
                                    headers=headers,
                                    timeout=self._settings.request_timeout_s,
                                    **kwargs,
                                )
                    self._proxy_manager.report_success(proxy)
                except Exception as exc:
                    self._proxy_manager.report_failure(proxy)
                    raise exc
            else:
                async for attempt in AsyncRetrying(
                    stop=stop_after_attempt(3),
                    wait=wait_exponential(multiplier=1, min=1, max=8),
                    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
                    reraise=True,
                ):
                    with attempt:
                        resp = await self._client.request(
                            method=method,
                            url=url,
                            headers=headers,
                            timeout=self._settings.request_timeout_s,
                            **kwargs,
                        )
        except Exception as exc:
            last_exc = exc

        elapsed_ms = (time.monotonic() - start) * 1000

        # Check for Bot Protection challenge or request failure
        is_bot_blocked = False
        if resp is not None:
            # 403, 503, 429 are classic challenge codes
            if resp.status_code in (403, 503, 429):
                is_bot_blocked = True
            elif "cloudflare" in resp.text.lower() or "captcha" in resp.text.lower():
                is_bot_blocked = True

        # Fallback to Playwright if bot blocked or network failed and browser is enabled
        if (is_bot_blocked or last_exc) and self._settings.enable_playwright and self._browser:
            _log.info("bot_block_or_network_failure_falling_back_to_playwright", url=url, status=resp.status_code if resp else 0)
            try:
                return await self._fetch_via_playwright(url, proxy, headers)
            except Exception as pw_exc:
                _log.error("playwright_fallback_failed", url=url, error=str(pw_exc))

        if last_exc:
            return FetchResult(
                url=url, status_code=0, headers={}, body="",
                elapsed_ms=elapsed_ms, error=str(last_exc), proxy_used=proxy,
            )

        assert resp is not None

        # 7. Response size guard
        content_length = int(resp.headers.get("content-length", "0") or "0")
        if content_length > MAX_RESPONSE_BYTES:
            raise ResponseTooLargeError(url, MAX_RESPONSE_BYTES)

        try:
            body = resp.text
        except Exception:
            body = resp.content.decode("utf-8", errors="replace")

        if len(body.encode()) > MAX_RESPONSE_BYTES:
            body = body[:MAX_RESPONSE_BYTES // 4]

        return FetchResult(
            url=str(resp.url),
            status_code=resp.status_code,
            headers=dict(resp.headers),
            body=body,
            elapsed_ms=elapsed_ms,
            redirected_to=str(resp.url) if str(resp.url) != url else None,
            proxy_used=proxy,
            browser_rendered=False,
            error=None if resp.status_code < 400 else f"HTTP {resp.status_code}",
        )

    async def _fetch_via_playwright(self, url: str, proxy_url: str | None, headers: dict[str, str]) -> FetchResult:
        """Fetch URL using headless Playwright browser to execute JS and evade anti-bots."""
        start = time.monotonic()
        
        # Configure proxy for the browser context if present
        context_kwargs: dict = {}
        if proxy_url:
            context_kwargs["proxy"] = {"server": proxy_url}
        if "User-Agent" in headers:
            context_kwargs["user_agent"] = headers["User-Agent"]

        async with await self._browser.new_context(**context_kwargs) as context:
            await context.set_extra_http_headers(headers)
            page = await context.new_page()
            
            try:
                # Go to page
                response = await page.goto(
                    url,
                    wait_until="domcontentloaded",
                    timeout=int(self._settings.request_timeout_s * 1000),
                )
                
                # Infinite scroll / lazy loading simulation: scroll down to trigger loading
                await page.evaluate("window.scrollTo(0, document.body.scrollHeight / 2)")
                await asyncio.sleep(0.5)
                await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
                await asyncio.sleep(0.5)
                
                body = await page.content()
                status_code = response.status if response else 200
                resp_headers = await response.all_headers() if response else {}
                redirected_url = page.url
                
                elapsed_ms = (time.monotonic() - start) * 1000
                _log.info("playwright_fetch_success", url=url, elapsed_ms=round(elapsed_ms))
                
                return FetchResult(
                    url=redirected_url,
                    status_code=status_code,
                    headers=resp_headers,
                    body=body,
                    elapsed_ms=elapsed_ms,
                    redirected_to=redirected_url if redirected_url != url else None,
                    proxy_used=proxy_url,
                    browser_rendered=True,
                    error=None if status_code < 400 else f"HTTP {status_code}",
                )
            finally:
                await page.close()

    async def fetch_json(self, url: str, **kwargs: Any) -> dict | list:
        """Fetch JSON endpoint, bypasses robots check."""
        result = await self.fetch(url, check_robots=False, **kwargs)
        if not result.ok:
            raise FetchError(f"JSON fetch failed: {result.error}", result.status_code)
        import json
        return json.loads(result.body)
