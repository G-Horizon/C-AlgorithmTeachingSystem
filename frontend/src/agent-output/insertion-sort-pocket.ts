import type { InteractionPointer, InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "for (int i = 1; i < n; i++) {",
  "    int key = a[i];",
  "    int j = i - 1;",
  "    while (j >= 0 && a[j] > key) {",
  "        a[j + 1] = a[j];",
  "        j--;",
  "    }",
  "    a[j + 1] = key;",
  "}",
];

export const INSERTION_SORT_POCKET_VALUES = [4, 2, 5, 1, 3] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function keyPointer(targetId: string): InteractionPointer {
  return { id: "key-pointer", label: "新牌", targetId, color: "#f97316" };
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  round: number,
  comparisons: number,
  shifts: number,
  targetId: string,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: [keyPointer(targetId)],
    meta: { "第": round, "比较": comparisons, "移动": shifts },
  };
}

export function createInsertionSortPocketSpec(values: readonly number[] = INSERTION_SORT_POCKET_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `insert-pocket-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let shifts = 0;

  steps.push({
    id: "insert-pocket-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0, working[1].id),
    activeTargets: [],
    message: "左手已有第一张，抓下一张。",
    codeLine: 1,
  });

  for (let i = 1; i < working.length; i += 1) {
    let j = i;
    while (j >= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `insert-pocket-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, shifts, key.id),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "把新牌拖到更大牌前面。" : "位置合适，不再左移。",
        codeLine: 4,
        expectedAction: shouldShift ? { type: "drag", target: key.id } : { type: "keep" },
      });

      if (!shouldShift) break;

      [working[j - 1], working[j]] = [working[j], working[j - 1]];
      shifts += 1;
      steps.push({
        id: `insert-pocket-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j - 1, j], i, i, comparisons, shifts, working[j - 1].id),
        activeTargets: [working[j - 1].id, working[j].id],
        message: "大牌右移，给新牌腾位。",
        codeLine: 5,
      });

      j -= 1;
    }

    steps.push({
      id: `insert-pocket-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, shifts, working[j].id),
      activeTargets: [],
      message: `第 ${i + 1} 张插好了！`,
      codeLine: 8,
    });
  }

  steps.push({
    id: "insert-pocket-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, shifts, working[0].id),
    activeTargets: [],
    message: "完成！全部从小到大排好啦！",
    codeLine: 8,
  });

  return {
    id: "insertion-sort-pocket",
    title: "插入排序 · 把新牌插进左手牌堆",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0, items[1].id),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
