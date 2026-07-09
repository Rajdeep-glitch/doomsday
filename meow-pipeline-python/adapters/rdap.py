"""
adapters/rdap.py
----------------
RDAP (Registration Data Access Protocol) lookup via rdap.org.
Returns WHOIS registrant country for a domain.

Ported from meow-pipeline/src/sources/enrichCompany.ts (RDAP section)
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from monitoring.logger import get_logger

if TYPE_CHECKING:
    from services.fetcher import FetcherService

_log = get_logger("adapters.rdap")


def _find_country(entities: list[Any]) -> str | None:
    """Recursively search RDAP entity list for a non-privacy-masked country."""
    _PRIVACY_KEYWORDS = frozenset([
        "privacy", "proxy", "whoisguard", "withheld",
        "domainsbyproxy", "contactprivacy", "identity protection", "whois protect",
    ])

    for entity in entities:
        vcard = entity.get("vcardArray", [None, []])[1]
        fn = ""
        country = ""
        if isinstance(vcard, list):
            for field in vcard:
                if not isinstance(field, list) or len(field) < 4:
                    continue
                name = field[0]
                value = field[3]
                if name in ("fn", "org"):
                    fn = str(value).lower()
                if name == "adr" and isinstance(value, list) and len(value) >= 7:
                    country = str(value[6] or "").strip()

        if country and not any(kw in fn for kw in _PRIVACY_KEYWORDS):
            return country

        nested = entity.get("entities", [])
        if nested:
            found = _find_country(nested)
            if found:
                return found
    return None


class RDAPAdapter:
    """Resolves domain registrant country via RDAP (rdap.org, free, no key)."""

    def __init__(self, fetcher: "FetcherService") -> None:
        self._fetcher = fetcher

    async def lookup(self, domain: str) -> str | None:
        try:
            data = await self._fetcher.fetch_json(
                f"https://rdap.org/domain/{domain}",
                check_robots=False,
            )
            if not isinstance(data, dict):
                return None
            return _find_country(data.get("entities", []))
        except Exception as exc:
            _log.debug("rdap_failed", domain=domain, error=str(exc))
            return None
