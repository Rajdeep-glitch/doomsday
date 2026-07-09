-- ═══════════════════════════════════════════════════════════════
-- Meow Platform — Canonical Database Schema
-- Generated from Drizzle ORM schema.ts (source of truth)
-- Run once to initialize a fresh database
-- ═══════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── companies ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  domain        TEXT        NOT NULL UNIQUE,
  name          TEXT,
  industry      TEXT,
  employee_count INTEGER,
  country       TEXT,
  country_source TEXT,
  state         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── technologies ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS technologies (
  id       UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  name     TEXT  NOT NULL UNIQUE,
  category TEXT,
  keywords JSONB
);

-- ── detections ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS detections (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id           UUID        NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  technology_id        UUID        NOT NULL REFERENCES technologies(id) ON DELETE CASCADE,
  confidence           INTEGER     NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  evidence             JSONB,
  source_type          TEXT        NOT NULL,
  corroborated_sources INTEGER     NOT NULL DEFAULT 1,
  detected_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, technology_id)
);

CREATE INDEX IF NOT EXISTS idx_detections_company ON detections(company_id);
CREATE INDEX IF NOT EXISTS idx_detections_tech    ON detections(technology_id);

-- ── job_posts ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS job_posts (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID        NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  source_url  TEXT        NOT NULL,
  source_type TEXT        NOT NULL,
  title       TEXT        NOT NULL,
  raw_text    TEXT        NOT NULL,
  posted_at   TIMESTAMPTZ,
  dedupe_hash TEXT        NOT NULL UNIQUE,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_posts_company ON job_posts(company_id);

-- ── crawl_jobs ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crawl_jobs (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     UUID        NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status         TEXT        NOT NULL DEFAULT 'pending',
  attempts       INTEGER     NOT NULL DEFAULT 0,
  last_error     TEXT,
  failure_reason TEXT,
  scheduled_for  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crawl_jobs_status ON crawl_jobs(status, scheduled_for);

-- ── api_keys ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS api_keys (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  key        TEXT        NOT NULL UNIQUE,
  name       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
