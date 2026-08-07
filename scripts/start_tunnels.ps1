<#
.SYNOPSIS
启动 Cloudflare Quick Tunnel（内网穿透），把本地前端/后端暴露到公网。

说明：
- Quick Tunnel 免费、无需账号，但 URL 每次重启都会变化（trycloudflare.com 随机域名），无可用性保证。
- 启动后用 PowerShell 查看 logs/tunnel-frontend.log 与 logs/tunnel-backend.log 中的
  "https://<xxx>.trycloudflare.com" 即最新访问地址。
- 若前端需要访问后端，把后端隧道 URL 写入仓库根目录 .env.local：
  VITE_API_BASE_URL=https://<backend-tunnel>.trycloudflare.com
  然后重启前端 dev server（vite 会从仓库根目录读取 env）。
#>
param(
  [int]$FrontendPort = 5173,
  [int]$BackendPort = 8000
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$cf = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cf) {
  Write-Host "[错误] 未找到 cloudflared，请先安装：winget install --id Cloudflare.cloudflared" -ForegroundColor Red
  exit 1
}

Write-Host "启动前端隧道 -> http://127.0.0.1:$FrontendPort"
Start-Process -FilePath $cf.Source -ArgumentList "tunnel","--url","http://127.0.0.1:$FrontendPort","--logfile",(Join-Path $logs "tunnel-frontend.log") -WindowStyle Hidden

Write-Host "启动后端隧道 -> http://127.0.0.1:$BackendPort"
Start-Process -FilePath $cf.Source -ArgumentList "tunnel","--url","http://127.0.0.1:$BackendPort","--logfile",(Join-Path $logs "tunnel-backend.log") -WindowStyle Hidden

Start-Sleep -Seconds 6
Write-Host "隧道已启动。最新公网地址："
Select-String -Path (Join-Path $logs "tunnel-frontend.log") -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -Last 1 | ForEach-Object { Write-Host ("  前端: " + ($_.Line -replace '.*(https://[a-z0-9-]+\.trycloudflare\.com).*','$1')) }
Select-String -Path (Join-Path $logs "tunnel-backend.log") -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -Last 1 | ForEach-Object { Write-Host ("  后端: " + ($_.Line -replace '.*(https://[a-z0-9-]+\.trycloudflare\.com).*','$1')) }
