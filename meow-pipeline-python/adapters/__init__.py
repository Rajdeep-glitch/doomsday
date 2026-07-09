"""adapters/__init__.py"""
from adapters.companies_house import CompaniesHouseAdapter
from adapters.sirene import SireneAdapter
from adapters.zefix import ZefixAdapter
from adapters.rdap import RDAPAdapter
from adapters.ip_geo import IPGeoAdapter

# ccTLD → country map (no network required)
CCTLD_MAP: dict[str, str] = {
    "de": "Germany", "fr": "France", "ch": "Switzerland", "at": "Austria",
    "uk": "United Kingdom", "dk": "Denmark", "fi": "Finland", "no": "Norway",
    "se": "Sweden", "is": "Iceland", "it": "Italy", "es": "Spain",
    "pt": "Portugal", "nl": "Netherlands", "be": "Belgium", "ie": "Ireland",
    "pl": "Poland", "cz": "Czech Republic", "sk": "Slovakia", "hu": "Hungary",
    "ro": "Romania", "bg": "Bulgaria", "gr": "Greece", "hr": "Croatia",
    "lt": "Lithuania", "lv": "Latvia", "ee": "Estonia", "si": "Slovenia",
    "lu": "Luxembourg", "mt": "Malta", "cy": "Cyprus", "jp": "Japan",
    "kr": "South Korea", "cn": "China", "in": "India", "au": "Australia",
    "nz": "New Zealand", "br": "Brazil", "mx": "Mexico", "ar": "Argentina",
    "za": "South Africa", "sg": "Singapore", "hk": "Hong Kong",
    "tw": "Taiwan", "il": "Israel", "tr": "Turkey", "ru": "Russia",
    "ca": "Canada",
}

SPECIAL_SUFFIXES: list[tuple[str, str]] = [
    ("co.uk", "United Kingdom"), ("org.uk", "United Kingdom"),
    ("ac.uk", "United Kingdom"), ("gov.uk", "United Kingdom"),
    ("com.au", "Australia"), ("co.nz", "New Zealand"),
    ("co.jp", "Japan"), ("co.in", "India"), ("co.il", "Israel"),
    ("com.br", "Brazil"), ("co.za", "South Africa"),
    ("com.mx", "Mexico"), ("co.kr", "South Korea"),
    ("com.cn", "China"), ("com.sg", "Singapore"),
    ("com.hk", "Hong Kong"),
]


def cctld_lookup(domain: str) -> str | None:
    """Return country from domain ccTLD, or None for generic TLDs."""
    lower = domain.lower().strip()
    for suffix, country in SPECIAL_SUFFIXES:
        if lower.endswith("." + suffix):
            return country
    parts = lower.split(".")
    if len(parts) >= 2:
        return CCTLD_MAP.get(parts[-1])
    return None


__all__ = [
    "CompaniesHouseAdapter", "SireneAdapter", "ZefixAdapter",
    "RDAPAdapter", "IPGeoAdapter", "cctld_lookup",
    "CCTLD_MAP", "SPECIAL_SUFFIXES",
]
