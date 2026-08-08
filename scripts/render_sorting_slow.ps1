# Render the six sorting scenes at 480p15 (-ql) and 1080p60 (-qh) sequentially.
$ErrorActionPreference = "Continue"
$scenes = @(
    @{ dir = "bubble_sort_scene";    cls = "BubbleSortVisualization" },
    @{ dir = "selection_sort_scene"; cls = "SelectionSortVisualization" },
    @{ dir = "insertion_sort_scene"; cls = "InsertionSortVisualization" },
    @{ dir = "counting_sort_scene";  cls = "CountingSortVisualization" },
    @{ dir = "merge_sort_scene";     cls = "MergeSortVisualization" },
    @{ dir = "quick_sort_scene";     cls = "QuickSortVisualization" }
)
$log = "C:\Users\Blizzard\Documents\算法可视化演示\scripts\render_sorting_slow.log"
$start = Get-Date
"=== render start $start ===" | Out-File -LiteralPath $log -Encoding UTF8
foreach ($s in $scenes) {
    $py = "manim/scenes/sorting/$($s.dir).py"
    "--- $($s.cls) -ql ---" | Out-File -LiteralPath $log -Append -Encoding UTF8
    python -m manim render -ql $py $($s.cls) 2>&1 | Select-Object -Last 2 | Out-File -LiteralPath $log -Append -Encoding UTF8
    "--- $($s.cls) -qh ---" | Out-File -LiteralPath $log -Append -Encoding UTF8
    python -m manim render -qh $py $($s.cls) 2>&1 | Select-Object -Last 2 | Out-File -LiteralPath $log -Append -Encoding UTF8
}
$end = Get-Date
"=== render end $end (elapsed $(( $end - $start ).TotalMinutes) min) ===" | Out-File -LiteralPath $log -Append -Encoding UTF8
