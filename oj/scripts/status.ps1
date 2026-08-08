# Show OJ status and recent judge logs
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
docker compose ps
Write-Host "`n--- oj-judge recent logs ---" -ForegroundColor Cyan
docker logs --tail 20 oj-judge 2>&1 | Select-String -Pattern "connected|Submission|End:" | Select-Object -Last 10