export const SELECTION_SORT_DEMO_VALUES = [6, 3, 5, 1, 4] as const;

export const SELECTION_SORT_VIDEO_URL =
  "/videos/selection_sort_scene/1080p60/SelectionSortVisualization.mp4";

export const SELECTION_SORT_CODE_LINES = [
  "for (int i = 0; i < n - 1; i++) {",
  "    int minIndex = i;",
  "    for (int j = i + 1; j < n; j++) {",
  "        if (a[j] < a[minIndex]) {",
  "            minIndex = j;",
  "        }",
  "    }",
  "    swap(a[i], a[minIndex]);",
  "}",
] as const;

export const SELECTION_SORT_MESSAGES = {
  ready: "每轮找出最小值！",
  init: "先假设左边最小。",
  scan: "看看当前数更小吗？",
  update: "发现更小的数！",
  keep: "当前最小值不变。",
  select: "把最小值放到左边。",
  swap: "最小值回到目标位！",
  pass: "左侧又排好一格！",
  complete: "太棒了！选择排序完成啦！",
  retryScan: "再看看，哪个数更小？",
  retryDrag: "把最小值拖到左边目标。",
  successScan: "判断正确，继续扫描！",
  successDrag: "对，最小值找到位置啦！",
  confirmInPlace: "最小值已在这里，继续。",
  retryInPlaceDrag: "它已经在目标位置，不需要交换。",
  demoPlaying: "自动演示中，随时可以暂停。",
} as const;
