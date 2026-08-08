# Stop Hydro OJ (data kept under oj/data)
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
docker compose stop