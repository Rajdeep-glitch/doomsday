"""
config/settings.py
------------------
Single source-of-truth for all environment variables and feature flags.
Uses pydantic-settings for validated, typed configuration loading.
"""
from __future__ import annotations

from functools import lru_cache
from pydantic import Field, PostgresDsn, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Load configuration from environment variables and/or a `.env` file.
    All fields are strictly typed; missing required fields raise on startup.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Database ──────────────────────────────────────────────────────────────
    database_url: str = Field(
        ...,
        description="Async-compatible PostgreSQL DSN, e.g. postgresql+asyncpg://user:pass@host/db",
    )

    # ── Concurrency & timeouts ────────────────────────────────────────────────
    pipeline_concurrency: int = Field(
        10, ge=1, le=100,
        description="Max simultaneous company crawl tasks",
    )
    request_timeout_s: float = Field(10.0, ge=1.0, le=120.0)
    per_company_timeout_s: float = Field(60.0, ge=10.0, le=600.0)

    # ── Rate limiting ─────────────────────────────────────────────────────────
    min_delay_ms: int = Field(300, ge=0)
    max_jitter_ms: int = Field(500, ge=0)

    # ── External API keys ─────────────────────────────────────────────────────
    uk_companies_house_key: str | None = Field(None, description="UK Companies House API key")
    zefix_username: str | None = Field(None, description="Swiss Zefix registry username")
    zefix_password: str | None = Field(None, description="Swiss Zefix registry password")
    producthunt_token: str | None = Field(None, description="Product Hunt OAuth Bearer token")
    meow_api_url: str = Field("http://localhost:3000", description="Internal Meow API endpoint")
    proxy_url: str | None = Field(None, description="Proxy URL, e.g. http://user:pass@host:port")
    proxy_list: list[str] = Field(default_factory=list, description="List of proxy URLs for rotation")

    # ── Feature Flags ─────────────────────────────────────────────────────────
    enable_dns_scan: bool = Field(True, description="Run DNS MX/TXT detection")
    enable_website_scan: bool = Field(True, description="Run HTTP headers and HTML scan")
    enable_ats_scraping: bool = Field(True, description="Scrape Greenhouse/Lever/etc.")
    enable_career_page: bool = Field(True, description="Fall back to /careers page scraping")
    enable_registry_lookup: bool = Field(True, description="Query national company registries")
    enable_rdap: bool = Field(True, description="Query RDAP/WHOIS for country enrichment")
    enable_ip_geo: bool = Field(True, description="IP geolocation fallback for country")
    enable_playwright: bool = Field(False, description="Use headless browser for JS-heavy pages")
    enable_ai_extraction: bool = Field(False, description="Use LLM for structured extraction")
    enable_discovery: bool = Field(True, description="Run automatic company discovery")

    # ── Logging ───────────────────────────────────────────────────────────────
    log_level: str = Field("INFO", description="Logging verbosity: DEBUG, INFO, WARNING, ERROR")
    log_format: str = Field(
        "console",
        description="'console' for human-readable output, 'json' for structured production logs",
    )

    # ── Circuit breaker ───────────────────────────────────────────────────────
    cb_failure_threshold: int = Field(5, ge=1)
    cb_recovery_timeout_s: float = Field(300.0, ge=10.0)

    @field_validator("database_url")
    @classmethod
    def validate_db_url(cls, v: str) -> str:
        if not v.startswith(("postgresql", "postgres")):
            raise ValueError("database_url must be a PostgreSQL connection string")
        # Ensure async driver
        if "asyncpg" not in v and "+asyncpg" not in v:
            # Silently coerce if driver is missing
            v = v.replace("postgresql://", "postgresql+asyncpg://", 1)
            v = v.replace("postgres://", "postgresql+asyncpg://", 1)
        return v

    @field_validator("log_level")
    @classmethod
    def validate_log_level(cls, v: str) -> str:
        allowed = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}
        if v.upper() not in allowed:
            raise ValueError(f"log_level must be one of {allowed}")
        return v.upper()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached singleton Settings instance."""
    return Settings()  # type: ignore[call-arg]
