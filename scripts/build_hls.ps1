<#
.SYNOPSIS
    把 media/videos 下的所有课程 MP4 转成 HLS 分段流（m3u8 + ts 分片），
    前端改用 hls.js 分段加载，分散服务器压力。

说明：
- 使用 `-c copy`（不重新编码），速度极快，仅做容器分片，画质不变。
- 输出布局：
    media/videos/<chapter>/1080p60/<Name>.mp4
        -> media/videos/<chapter>/1080p60/<Name>.hls/index.m3u8
        -> media/videos/<chapter>/1080p60/<Name>.hls/seg-00000.ts ...
- 默认跳过已生成且比源 MP4 新的输出；加 -Force 强制重建。
- 自动跳过 partial_movie_files 与 *.locked-backup 等中间产物。
#>
param(
    [switch]$Force,
    [string]$Root = ""
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8NoBom
$OutputEncoding = $utf8NoBom

if (-not $Root) {
    $Root = Split-Path -Parent $PSScriptRoot
}
$VideosDir = Join-Path $Root "media\videos"

$ffmpeg = Get-Command ffmpeg -ErrorAction Stop
if (-not $ffmpeg) {
    Write-Host "[错误] 未找到 ffmpeg，请先安装并加入 PATH。" -ForegroundColor Red
    exit 1
}

$mp4s = Get-ChildItem -LiteralPath $VideosDir -Recurse -Filter *.mp4 | Where-Object {
    $_.FullName -notmatch 'partial_movie_files' -and
    $_.Name -notlike '*.locked-backup*' -and
    $_.FullName -notmatch '\.hls[\\/]'
}

Write-Host "找到 MP4 视频: $($mp4s.Count) 个"
$built = 0
$skipped = 0
$failed = @()

foreach ($mp4 in $mp4s) {
    $hlsDir = Join-Path $mp4.DirectoryName ($mp4.BaseName + ".hls")
    $playlist = Join-Path $hlsDir "index.m3u8"
    $isCurrent = $false
    if (-not $Force -and (Test-Path -LiteralPath $playlist)) {
        $pl = Get-Item -LiteralPath $playlist
        if ($pl.LastWriteTime -ge $mp4.LastWriteTime) {
            $isCurrent = $true
        }
    }
    if ($isCurrent) {
        $skipped++
        continue
    }

    New-Item -ItemType Directory -Force -Path $hlsDir | Out-Null
    $segmentPattern = Join-Path $hlsDir "seg-%05d.ts"

    Write-Host ("  生成: " + $mp4.FullName.Substring($VideosDir.Length + 1))
    & $ffmpeg.Source -y -hide_banner -loglevel error `
        -i $mp4.FullName `
        -c copy `
        -hls_time 6 `
        -hls_playlist_type vod `
        -hls_segment_filename $segmentPattern `
        $playlist 2>&1 | Out-Null

    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $playlist)) {
        $failed += $mp4.FullName
        Write-Host ("  [失败] " + $mp4.Name) -ForegroundColor Red
    } else {
        $built++
    }
}

Write-Host ""
Write-Host "完成: 新增 $built 个，跳过 $skipped 个，失败 $($failed.Count) 个"
if ($failed.Count -gt 0) {
    Write-Host "失败列表:" -ForegroundColor Red
    $failed | ForEach-Object { Write-Host "  $_" }
    exit 1
}
