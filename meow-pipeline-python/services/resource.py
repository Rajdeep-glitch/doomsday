"""
services/resource.py
--------------------
Async Resource Manager — single lifecycle owner of all shared I/O resources.

Resources managed:
  - HTTPX async client         (shared HTTP connection pool)
  - DNS async resolver         (dnspython)
  - SQLAlchemy async engine    (asyncpg connection pool)

Design
------
  ResourceManager is an async context manager. Usage:

      async with ResourceManager(settings) as rm:
          fetcher = FetcherService(rm.http_client)
          detector = DirectDetector(rm.http_client, rm.resolver)

  All services receive the shared resources through dependency injection —
  they never create their own clients/resolvers.

Benefits
--------
  - Single HTTP connection pool shared across all services
  - Single DNS resolver with response caching
  - Controlled startup / graceful shutdown sequencing
  - Simple unit testing (pass a mock ResourceManager)
"""
from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING, Any

import httpx
from dns.asyncresolver import Resolver as AsyncResolver

from config.settings import Settings
from core.constants import (
    DEFAULT_REQUEST_TIMEOUT_S,
    USER_AGENT,
)
from monitoring.logger import get_logger
from storage.client import dispose_engine, get_engine

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncEngine

_log = get_logger("resource_manager")


class ResourceManager:
    """
    Central async lifecycle manager for all shared I/O resources.

    Instantiate once per pipeline run (or process lifetime).
    Resources are initialized in __aenter__ and cleaned up in __aexit__.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._http_client: httpx.AsyncClient | None = None
        self._resolver: AsyncResolver | None = None
        self._engine: Any = None
        self._playwright_ctx: Any = None
        self._browser: Any = None
        from services.proxy import ProxyManager
        self._proxy_manager = ProxyManager(settings)

    # ── Public resource accessors ──────────────────────────────────────────────

    @property
    def http_client(self) -> httpx.AsyncClient:
        if not self._http_client:
            raise RuntimeError("ResourceManager not entered — call async with ResourceManager()")
        return self._http_client

    @property
    def resolver(self) -> AsyncResolver:
        if not self._resolver:
            raise RuntimeError("ResourceManager not entered")
        return self._resolver

    @property
    def engine(self) -> Any:
        if not self._engine:
            raise RuntimeError("ResourceManager not entered")
        return self._engine

    @property
    def browser(self) -> Any:
        return self._browser

    @property
    def proxy_manager(self) -> ProxyManager:
        return self._proxy_manager

    # ── Lifecycle ──────────────────────────────────────────────────────────────

    async def __aenter__(self) -> "ResourceManager":
        await self._startup()
        return self

    async def __aexit__(self, *_: Any) -> None:
        await self._shutdown()

    async def _startup(self) -> None:
        _log.info("resource_manager_startup")

        # ── HTTP client ───────────────────────────────────────────────────────
        self._http_client = httpx.AsyncClient(
            http2=True,
            timeout=httpx.Timeout(self._settings.request_timeout_s),
            limits=httpx.Limits(
                max_connections=200,
                max_keepalive_connections=40,
                keepalive_expiry=30,
            ),
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
                "Accept-Encoding": "gzip, deflate, br",
            },
            follow_redirects=True,
        )

        # ── DNS resolver ──────────────────────────────────────────────────────
        self._resolver = AsyncResolver()
        self._resolver.timeout = 5
        self._resolver.lifetime = 10
        self._resolver.cache = True  # type: ignore[assignment]

        # ── Playwright ────────────────────────────────────────────────────────
        if self._settings.enable_playwright:
            try:
                from playwright.async_api import async_playwright
                self._playwright_ctx = await async_playwright().start()
                self._browser = await self._playwright_ctx.chromium.launch(headless=True)
                _log.info("playwright_browser_ready")
            except Exception as exc:
                _log.error("playwright_startup_failed", error=str(exc))

        # ── Database engine ───────────────────────────────────────────────────
        self._engine = get_engine(
            self._settings.database_url,
            pool_size=20,
            max_overflow=10,
        )

        _log.info("resource_manager_ready")

    async def _shutdown(self) -> None:
        _log.info("resource_manager_shutdown")

        # Shut down in reverse order of startup

        # 1. Close HTTP connections
        if self._http_client:
            await self._http_client.aclose()
            self._http_client = None
            _log.debug("http_client_closed")

        # 2. Close Playwright browser
        if self._browser:
            try:
                await self._browser.close()
            except Exception:
                pass
            self._browser = None
        if self._playwright_ctx:
            try:
                await self._playwright_ctx.stop()
            except Exception:
                pass
            self._playwright_ctx = None
            _log.debug("playwright_stopped")

        # 3. Dispose DB connection pool
        await dispose_engine()

        _log.info("resource_manager_shutdown_complete")

    # ── Health check ───────────────────────────────────────────────────────────

    async def health(self) -> dict[str, Any]:
        """Probe all managed resources and return a status dict."""
        results: dict[str, Any] = {}

        # HTTP: hit an internal endpoint or a well-known URL
        try:
            assert self._http_client is not None
            r = await self._http_client.get("https://www.google.com", timeout=5)
            results["http"] = "ok" if r.status_code == 200 else f"status_{r.status_code}"
        except Exception as exc:
            results["http"] = f"error: {exc!s}"

        # DNS
        try:
            assert self._resolver is not None
            await self._resolver.resolve("google.com", "A")
            results["dns"] = "ok"
        except Exception as exc:
            results["dns"] = f"error: {exc!s}"

        # Database
        try:
            assert self._engine is not None
            async with self._engine.connect() as conn:
                await conn.execute_text("SELECT 1")  # type: ignore[attr-defined]
            results["db"] = "ok"
        except Exception as exc:
            results["db"] = f"error: {exc!s}"

        overall = "ok" if all(v == "ok" for v in results.values()) else "degraded"
        return {"status": overall, "components": results}
