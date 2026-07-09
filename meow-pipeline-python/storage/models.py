"""
storage/models.py
-----------------
SQLAlchemy ORM table declarations.

These map 1-to-1 to the existing Postgres schema created by the TypeScript
Drizzle migrations — column names, types, and constraints are preserved so
the Hono API and Next.js dashboard continue to work without changes.

Dependency rule: imports only SQLAlchemy and the standard library.
"""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class CompanyModel(Base):
    __tablename__ = "companies"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    domain: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    name: Mapped[str | None] = mapped_column(Text)
    industry: Mapped[str | None] = mapped_column(Text)
    employee_count: Mapped[int | None] = mapped_column(Integer)
    country: Mapped[str | None] = mapped_column(Text)
    country_source: Mapped[str | None] = mapped_column(Text)
    state: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    crawl_jobs: Mapped[list["CrawlJobModel"]] = relationship(back_populates="company")
    job_posts: Mapped[list["JobPostModel"]] = relationship(back_populates="company")
    detections: Mapped[list["DetectionModel"]] = relationship(back_populates="company")


class TechnologyModel(Base):
    __tablename__ = "technologies"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    category: Mapped[str | None] = mapped_column(Text)
    keywords: Mapped[list | None] = mapped_column(JSONB)    # string[]

    detections: Mapped[list["DetectionModel"]] = relationship(back_populates="technology")


class DetectionModel(Base):
    __tablename__ = "detections"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    company_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("companies.id"), nullable=False
    )
    technology_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("technologies.id"), nullable=False
    )
    confidence: Mapped[int] = mapped_column(Integer, nullable=False)
    evidence: Mapped[list | None] = mapped_column(JSONB)
    source_type: Mapped[str] = mapped_column(Text, nullable=False)   # job_text|website|dns|ai
    corroborated_sources: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    detected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    company: Mapped["CompanyModel"] = relationship(back_populates="detections")
    technology: Mapped["TechnologyModel"] = relationship(back_populates="detections")

    __table_args__ = (
        # Used for upsert idempotency
        UniqueConstraint("company_id", "technology_id", name="uq_detection_company_tech"),
        Index("idx_detections_lookup", "company_id", "technology_id"),
    )


class JobPostModel(Base):
    __tablename__ = "job_posts"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    company_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("companies.id"), nullable=False
    )
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    source_type: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    dedupe_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    company: Mapped["CompanyModel"] = relationship(back_populates="job_posts")


class CrawlJobModel(Base):
    __tablename__ = "crawl_jobs"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    company_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("companies.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(Text, nullable=False, default="pending")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_error: Mapped[str | None] = mapped_column(Text)
    failure_reason: Mapped[str | None] = mapped_column(Text)
    scheduled_for: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    company: Mapped["CompanyModel"] = relationship(back_populates="crawl_jobs")

    __table_args__ = (
        # Efficient status-based queue polling
        Index("idx_crawl_jobs_status", "status", "scheduled_for"),
    )


class ApiKeyModel(Base):
    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    name: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Short-name aliases (used by persistence.py / runner.py) ──────────────────
Company    = CompanyModel
Technology = TechnologyModel
Detection  = DetectionModel
JobPost    = JobPostModel
CrawlJob   = CrawlJobModel
ApiKey     = ApiKeyModel
