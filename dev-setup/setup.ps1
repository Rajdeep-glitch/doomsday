# Meow Platform — Windows Setup Script
# Run from the root e:\dataintrude directory
# Requires: Docker Desktop, Node.js 20+, Python 3.11+, Git

param(
  [switch]$SkipDocker,
  [switch]$SkipInstall,
  [switch]$SkipSeed
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $Root

Write-Host "`n══════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  Meow Platform — Local Setup" -ForegroundColor Cyan
Write-Host "══════════════════════════════════════════════`n" -ForegroundColor Cyan

# ── 1. Check prerequisites ─────────────────────────────────────
Write-Host "[1/6] Checking prerequisites..." -ForegroundColor Yellow

$missing = @()
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { $missing += "Node.js 20+" }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { $missing += "Docker Desktop" }
if (-not (Get-Command py -ErrorAction SilentlyContinue) -and -not (Get-Command python -ErrorAction SilentlyContinue)) { $missing += "Python 3.11+" }

if ($missing.Count -gt 0) {
  Write-Host "ERROR: Missing prerequisites: $($missing -join ', ')" -ForegroundColor Red
  Write-Host "Install them and re-run this script." -ForegroundColor Red
  exit 1
}
Write-Host "  ✓ All prerequisites found" -ForegroundColor Green

# ── 2. Start PostgreSQL via Docker ────────────────────────────
if (-not $SkipDocker) {
  Write-Host "[2/6] Starting PostgreSQL (Docker)..." -ForegroundColor Yellow
  Set-Location $Root
  docker compose up -d postgres
  
  Write-Host "  Waiting for Postgres to be ready..."
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    $result = docker exec meow_postgres pg_isready -U meow -d meow 2>&1
    if ($result -match "accepting connections") { $ready = $true; break }
    Start-Sleep 2
  }
  if (-not $ready) { Write-Host "ERROR: Postgres did not become ready in time" -ForegroundColor Red; exit 1 }
  Write-Host "  ✓ PostgreSQL ready on port 5432" -ForegroundColor Green
} else {
  Write-Host "[2/6] Skipping Docker (--SkipDocker)" -ForegroundColor Gray
}

# ── 3. Install npm dependencies ───────────────────────────────
if (-not $SkipInstall) {
  Write-Host "[3/6] Installing npm dependencies..." -ForegroundColor Yellow
  
  $npmDirs = @("meow-api", "meow-pipeline", "meow-dashboard-")
  foreach ($dir in $npmDirs) {
    $path = Join-Path $RepoRoot $dir
    if (Test-Path $path) {
      Write-Host "  Installing $dir..."
      Push-Location $path
      npm install --silent
      Pop-Location
      Write-Host "  ✓ $dir" -ForegroundColor Green
    }
  }
  
  # Python deps
  Write-Host "  Installing Python dependencies..."
  $pyPath = Join-Path $RepoRoot "meow-pipeline-python"
  if (Test-Path $pyPath) {
    Push-Location $pyPath
    py -3 -m pip install -e ".[dev]" --quiet
    Pop-Location
    Write-Host "  ✓ meow-pipeline-python" -ForegroundColor Green
  }
} else {
  Write-Host "[3/6] Skipping install (--SkipInstall)" -ForegroundColor Gray
}

# ── 4. Copy .env files ────────────────────────────────────────
Write-Host "[4/6] Setting up environment files..." -ForegroundColor Yellow

$DB_URL = "postgresql://meow:meow_dev_password@localhost:5432/meow"

$envFiles = @{
  "meow-api"               = "DATABASE_URL=$DB_URL`nPORT=3001"
  "meow-pipeline"          = "DATABASE_URL=$DB_URL"
  "meow-pipeline-python"   = "DATABASE_URL=postgresql+asyncpg://meow:meow_dev_password@localhost:5432/meow`nLOG_FORMAT=console`nLOG_LEVEL=INFO`nPIPELINE_CONCURRENCY=5`nENABLE_DNS_SCAN=true`nENABLE_WEBSITE_SCAN=true`nENABLE_ATS_SCRAPING=true`nENABLE_CAREER_PAGE=true`nENABLE_REGISTRY_LOOKUP=false`nENABLE_RDAP=true`nENABLE_IP_GEO=true"
  "meow-dashboard-"        = "NEXT_PUBLIC_API_URL=http://localhost:3001"
}

foreach ($repo in $envFiles.Keys) {
  $envPath = Join-Path $RepoRoot $repo ".env"
  if (-not (Test-Path $envPath)) {
    $envFiles[$repo] | Out-File -FilePath $envPath -Encoding utf8 -NoNewline
    Write-Host "  ✓ Created $repo/.env" -ForegroundColor Green
  } else {
    Write-Host "  ~ $repo/.env already exists (skipping)" -ForegroundColor Gray
  }
}

# Dashboard also needs .env.local for Next.js
$dashboardEnvLocal = Join-Path $RepoRoot "meow-dashboard-" ".env.local"
if (-not (Test-Path $dashboardEnvLocal)) {
  "NEXT_PUBLIC_API_URL=http://localhost:3001" | Out-File -FilePath $dashboardEnvLocal -Encoding utf8 -NoNewline
  Write-Host "  ✓ Created meow-dashboard-/.env.local" -ForegroundColor Green
}

# ── 5. Run database migrations ────────────────────────────────
if (-not $SkipSeed) {
  Write-Host "[5/6] Running database migrations & seed..." -ForegroundColor Yellow
  
  # Check if schema already exists
  $tableCheck = docker exec meow_postgres psql -U meow -d meow -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='companies';" 2>&1
  
  if ($tableCheck -match "^\s*0\s*$") {
    docker exec -i meow_postgres psql -U meow -d meow -f /dev/stdin < (Join-Path $Root "migrate.sql")
    Write-Host "  ✓ Schema migrated" -ForegroundColor Green
    docker exec -i meow_postgres psql -U meow -d meow -f /dev/stdin < (Join-Path $Root "seed.sql")
    Write-Host "  ✓ Seed data inserted (60+ technologies, dev API key)" -ForegroundColor Green
  } else {
    Write-Host "  ~ Schema already exists (skipping migration)" -ForegroundColor Gray
  }
} else {
  Write-Host "[5/6] Skipping DB seed (--SkipSeed)" -ForegroundColor Gray
}

# ── 6. Summary ───────────────────────────────────────────────
Write-Host "[6/6] Setup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "══════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  Services & URLs" -ForegroundColor Cyan  
Write-Host "══════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  PostgreSQL:  postgresql://meow:meow_dev_password@localhost:5432/meow"
Write-Host "  Dev API key: meow-dev-key-local-2024"
Write-Host ""
Write-Host "  Start services (run in separate terminals):"
Write-Host "    [API]       cd meow-api         && npm run dev:local" -ForegroundColor Yellow
Write-Host "    [Dashboard] cd meow-dashboard-   && npm run dev" -ForegroundColor Yellow
Write-Host "    [TS Pipeline] cd meow-pipeline   && npm run start" -ForegroundColor Yellow
Write-Host "    [Py Pipeline] cd meow-pipeline-python && py -3 run.py" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Or start everything at once:"
Write-Host "    .\dev-setup\start-all.ps1" -ForegroundColor Cyan
Write-Host ""
