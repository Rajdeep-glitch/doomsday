# Meow Pipeline — Python Data Engine

Production-grade async web scraping, technology detection, and company enrichment pipeline.

## Architecture

```
Core (no deps)
  └── constants.py, enums.py, state_machine.py, interfaces.py

Domain (imports: core only)
  └── schemas.py (Pydantic models), context.py (PipelineContext)

Config (imports: core, pydantic)
  └── settings.py, exceptions.py, registries.py

Monitoring (imports: config)
  └── logger.py (structlog), metrics.py (GlobalMetrics), tracer.py

Storage (imports: core, monitoring)
  └── models.py (SQLAlchemy ORM), client.py (engine), postgres.py (driver)

Services (imports: everything above)
  └── resource.py (ResourceManager), fetcher.py, detector.py,
      persistence.py, enrichment.py

Parsers (imports: domain, config)
  └── html.py, robots.py

Detectors (imports: core, domain, services)
  └── dns.py, website.py, ats.py

Adapters (imports: domain, config, services)
  └── companies_house.py, sirene.py, zefix.py

Discovery (imports: domain, config, services)
  └── ycombinator.py, producthunt.py, registry_sources.py

Scheduler (imports: everything)
  └── runner.py, coordinator.py, heartbeat.py

run.py  ←  entrypoint
```

## Pipeline State Machine

```
PENDING → FETCHING → PARSING → DETECTING → ENRICHING → PERSISTING → COMPLETED
                                                                ↓ (any stage)
                                                          FAILED_<stage>
                                                                ↓ (retry)
                                                            PENDING
```

## Quick Start

```bash
# 1. Install dependencies
pip install -e ".[dev]"

# 2. Copy and fill environment config
cp .env.example .env

# 3. Run tests (no DB required)
pytest tests/test_phase1.py -v

# 4. Run the pipeline
python run.py
```

## Project Structure

```
meow-pipeline-python/
├── core/           # Zero-dependency foundation: constants, enums, state machine, interfaces
├── config/         # Pydantic settings, exception taxonomy, plugin registries
├── domain/         # Pydantic result schemas, PipelineContext, version objects
├── monitoring/     # Structured logging (structlog), metrics, OTLP-compatible tracer
├── storage/        # SQLAlchemy models + asyncpg driver + PostgreSQL upserts
├── services/       # ResourceManager + all service implementations
├── parsers/        # HTML/JSON/RSS/robots.txt parsers
├── detectors/      # DNS, website, ATS scraper implementations
├── adapters/       # Registry API wrappers (Companies House, Sirene, Zefix)
├── discovery/      # Company discovery sources (YC, Product Hunt, etc.)
├── scheduler/      # Batch runner, coordinator, heartbeat
├── sdk/            # Public extension SDK for custom crawlers/detectors
├── tests/          # Pytest suite (no external dependencies)
├── pyproject.toml  # PEP 621 packaging
└── .env.example    # Environment variable template
```

## Dependency Inversion Rule

```
Infrastructure → Adapters → Services → Domain → Core
```

No layer imports from a layer above it. All cross-layer communication uses the ABCs in `core/interfaces.py`.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | ✅ | — | `postgresql+asyncpg://...` |
| `PIPELINE_CONCURRENCY` | | 10 | Max simultaneous company crawls |
| `REQUEST_TIMEOUT_S` | | 10.0 | HTTP request timeout |
| `ENABLE_DNS_SCAN` | | true | Enable DNS MX/TXT detection |
| `ENABLE_PLAYWRIGHT` | | false | Headless browser for JS-heavy sites |
| `LOG_FORMAT` | | console | `console` or `json` |

See `.env.example` for the full list.
