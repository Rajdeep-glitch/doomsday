# 🐱 Meow Technographic Platform

A production-grade, highly scalable technographic intelligence platform. It crawls corporate websites, analyzes DNS signatures, scrapes job boards (Greenhouse, Lever, Ashby, Workable), and extracts technology usage signals using a boundary-aware regex rule engine.

## Repository Map

* **`meow-dashboard-`**: Next.js 15 frontend providing real-time dashboards, filtering by country/state/industry/confidence, technology profiles, and CSV export.
* **`meow-api`**: Hono HTTP API serving statistics and querying database detections. Works locally via direct Node HTTP wrapper or on Cloudflare Workers.
* **`meow-pipeline-python`**: The new async Python crawling engine powered by HTTPX, selectolax, SQLAlchemy 2.0, and Pydantic.
* **`meow-pipeline`**: The original TypeScript crawler (runs alongside or can be replaced by the Python engine).
* **`meow-delivery`**: Utility scripts for csv export and company seeding.
* **`dev-setup`**: Docker Compose configuration and setup scripts for database bootstrapping.

---

## Quick Start (Local Development)

### Prerequisites

* [Docker Desktop](https://www.docker.com/products/docker-desktop/)
* [Node.js](https://nodejs.org/) v20 or newer
* [Python](https://www.python.org/) v3.11 or newer

### Setup the Entire Platform

Run the automatic setup script from the project root:

```powershell
# On Windows PowerShell (Administrator recommended)
.\dev-setup\setup.ps1
```

This will automatically:
1. Start a local PostgreSQL 16 database container in Docker on port `5432`.
2. Seed the database with the schema, 60+ core technology definitions, and a developer API key.
3. Install all npm dependencies for the API, Dashboard, and TS Pipeline.
4. Set up `.env` files for each repository with correct credentials.
5. Install Python dependencies in editable mode (`pip install -e .[dev]`).

---

## Running the Services

You can start all web services simultaneously in separate windows:

```powershell
.\dev-setup\start-all.ps1
```

Or run them individually in separate terminals:

### 1. Database (Docker)
Ensure Docker is running, then:
```bash
cd dev-setup
docker compose up -d postgres
```

### 2. Hono REST API (Port 3001)
```bash
cd meow-api
npm run dev:local
```

### 3. Next.js Dashboard (Port 3000)
```bash
cd meow-dashboard-
npm run dev
```

### 4. Python Data Engine (Crawler)
To process pending crawl jobs once:
```bash
cd meow-pipeline-python
py -3 run.py
```
To run in daemon mode (polls the database every 60s for new jobs):
```bash
py -3 run.py --watch
```
To automatically discover YC companies, queue them, and process:
```bash
py -3 run.py --discover
```
To run the test suite:
```bash
py -3 -m pytest
```

---

## Verification Endpoints
* **Dashboard**: [http://localhost:3000](http://localhost:3000)
* **API Health**: [http://localhost:3001/health](http://localhost:3001/health)
* **API Stats**: [http://localhost:3001/technologies](http://localhost:3001/technologies)
