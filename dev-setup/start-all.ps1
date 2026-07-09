# Meow Platform — Start All Services
# Opens 4 separate PowerShell windows, one per service.
# Run from the repo root: .\dev-setup\start-all.ps1

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $Root

Write-Host "Starting all Meow services..." -ForegroundColor Cyan

# API (Hono, port 3001)
Start-Process powershell -ArgumentList "-NoExit", "-Command", `
  "Set-Location '$RepoRoot\meow-api'; Write-Host 'Meow API — port 3001' -ForegroundColor Cyan; npm run dev:local" `
  -WindowStyle Normal

Start-Sleep 2

# Dashboard (Next.js, port 3000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", `
  "Set-Location '$RepoRoot\meow-dashboard-'; Write-Host 'Meow Dashboard — port 3000' -ForegroundColor Cyan; npm run dev" `
  -WindowStyle Normal

Start-Sleep 2

# TypeScript Pipeline
Start-Process powershell -ArgumentList "-NoExit", "-Command", `
  "Set-Location '$RepoRoot\meow-pipeline'; Write-Host 'Meow Pipeline (TypeScript)' -ForegroundColor Cyan; npm start" `
  -WindowStyle Normal

Write-Host ""
Write-Host "Services started:" -ForegroundColor Green
Write-Host "  Dashboard: http://localhost:3000" -ForegroundColor Yellow
Write-Host "  API:       http://localhost:3001" -ForegroundColor Yellow
Write-Host "  API health: http://localhost:3001/health" -ForegroundColor Yellow
Write-Host ""
Write-Host "Run Python pipeline separately:" -ForegroundColor Gray
Write-Host "  cd meow-pipeline-python && py -3 run.py" -ForegroundColor Gray
