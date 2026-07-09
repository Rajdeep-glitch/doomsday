"""domain/version.py — Version value objects."""
from dataclasses import dataclass


@dataclass(frozen=True)
class SemVer:
    major: int
    minor: int
    patch: int

    def __str__(self) -> str:
        return f"{self.major}.{self.minor}.{self.patch}"

    @classmethod
    def parse(cls, s: str) -> "SemVer":
        parts = s.split(".")
        if len(parts) != 3:
            raise ValueError(f"Invalid semver: {s!r}")
        return cls(int(parts[0]), int(parts[1]), int(parts[2]))


RULE_VERSION    = SemVer(1, 0, 0)
PIPELINE_VERSION = SemVer(1, 0, 0)
SCHEMA_VERSION  = SemVer(1, 0, 0)
"""domain/__init__.py"""
