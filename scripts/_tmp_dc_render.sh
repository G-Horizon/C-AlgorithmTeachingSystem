#!/usr/bin/env bash
# Sequential low-quality render of the 8 divide & conquer scenes for validation.
set -u
cd "C:\Users\Blizzard\Documents\算法可视化演示"
for scene in DivideBinarySearchVisualization DivideBinaryBoundaryVisualization DivideMergeSortVisualization DivideQuickSortVisualization DivideFastPowerVisualization DivideInversionVisualization DivideRecursionTreeVisualization; do
  echo "=== RENDER $scene ==="
  python -m manim render -ql manim/scenes/divide_conquer/divide_conquer_scenes.py "$scene" 2>&1 | tail -4
  code=${PIPESTATUS[0]}
  echo "=== EXIT $scene -> $code ==="
  if [ "$code" -ne 0 ]; then
    echo "RENDER FAILED: $scene"
  fi
done
echo "ALL_DONE"
