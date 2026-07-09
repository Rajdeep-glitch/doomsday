"""
config/registries.py
--------------------
Centralized plugin registries.
Import and instantiate scrapers/detectors/sources ONCE here,
not scattered across multiple __init__.py files.

Usage
-----
    from config.registries import ats_registry, detector_registry

    scrapers = ats_registry.all()
    for scraper in scrapers:
        results = await scraper.scrape(domain, name, ctx)
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Generic, TypeVar

if TYPE_CHECKING:
    from core.interfaces import (
        BaseATSScraper,
        BaseDirectDetector,
        BaseDiscoverySource,
        BaseAdapter,
    )

T = TypeVar("T")


class Registry(Generic[T]):
    """
    Generic, ordered plugin registry.
    Plugins are registered by string key so they can be enabled/disabled
    individually via feature flags at runtime.
    """

    def __init__(self, name: str) -> None:
        self._name = name
        self._plugins: dict[str, T] = {}

    def register(self, key: str, plugin: T) -> None:
        if key in self._plugins:
            raise ValueError(f"[{self._name}] Plugin {key!r} is already registered")
        self._plugins[key] = plugin

    def get(self, key: str) -> T | None:
        return self._plugins.get(key)

    def all(self) -> list[T]:
        return list(self._plugins.values())

    def keys(self) -> list[str]:
        return list(self._plugins.keys())

    def __len__(self) -> int:
        return len(self._plugins)

    def __repr__(self) -> str:
        return f"Registry(name={self._name!r}, plugins={self.keys()})"


# ── Registry singletons ────────────────────────────────────────────────────────
# These are populated in each package's __init__.py by calling .register()

ats_registry: Registry["BaseATSScraper"] = Registry("ATS")
"""ATS job-board scrapers: greenhouse, lever, ashby, workable, career_page."""

detector_registry: Registry["BaseDirectDetector"] = Registry("Detector")
"""Direct infrastructure detectors: dns, website."""

discovery_registry: Registry["BaseDiscoverySource"] = Registry("Discovery")
"""Company discovery sources: ycombinator, producthunt, norway_brreg, etc."""

enrichment_registry: Registry["BaseAdapter"] = Registry("Enrichment")
"""Registry / geolocation adapters: companies_house, sirene, zefix, rdap, ip_geo."""
