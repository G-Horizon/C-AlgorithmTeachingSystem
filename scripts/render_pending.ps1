$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root "scripts\render_pending.log"
$start = Get-Date
"=== pending render start $start ===" | Out-File -LiteralPath $log -Encoding UTF8

function Render-Scene([string]$py, [string]$cls, [string]$qual, [string]$outDir, [string]$outName) {
    $out = Join-Path $outDir $outName
    $bak = Join-Path $outDir ($outName + ".locked-backup")
    try {
        $fs = [System.IO.File]::Open($out, [System.IO.FileMode]::Open, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
        $fs.Close()
    } catch {
        try {
            Move-Item -LiteralPath $out -Destination $bak -Force
            "renamed locked $outName -> .locked-backup" | Out-File -LiteralPath $log -Append -Encoding UTF8
        } catch {
            "rename FAILED for $outName : $($_.Exception.Message)" | Out-File -LiteralPath $log -Append -Encoding UTF8
        }
    }
    "--- $cls $qual ---" | Out-File -LiteralPath $log -Append -Encoding UTF8
    python -m manim render $qual (Join-Path $root ("manim\scenes\sorting\" + $py)) $cls 2>&1 | Select-Object -Last 2 | Out-File -LiteralPath $log -Append -Encoding UTF8
}

Render-Scene "selection_sort_scene.py" "SelectionSortVisualization" "-qh" (Join-Path $root "media\videos\selection_sort_scene\1080p60") "SelectionSortVisualization.mp4"
Render-Scene "quick_sort_scene.py" "QuickSortVisualization" "-ql" (Join-Path $root "media\videos\quick_sort_scene\480p15") "QuickSortVisualization.mp4"

$end = Get-Date
"=== pending render end $end (elapsed $(( $end - $start ).TotalMinutes) min) ===" | Out-File -LiteralPath $log -Append -Encoding UTF8
