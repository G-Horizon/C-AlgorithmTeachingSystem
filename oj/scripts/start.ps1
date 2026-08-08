# Start Hydro OJ (first time: docker compose up -d --build)
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
docker compose up -d
docker compose ps
Write-Host "OJ: http://localhost:8088" -ForegroundColor Green