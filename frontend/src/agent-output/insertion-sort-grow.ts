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

const L_LOOP = 1;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;
const L_END = 9;

export const INSERTION_SORT_GROW_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  round: number,
  comparisons: number,
  moves: number,
  keyTargetId?: string,
): SequenceState {
  const pointers: InteractionPointer[] = keyTargetId
    ? [{ id: "insert-key", label: "新牌", targetId: keyTargetId, color: "#f97316" }]
    : [];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

function insertRound(
  steps: InteractionStep<SequenceState>[],
  working: SequenceItem[],
  round: number,
  counters: { comparisons: number; moves: number },
): void {
  for (let j = round; j >= 1; j -= 1) {
    const left = working[j - 1];
    const key = working[j];
    counters.comparisons += 1;
    const shouldShift = key.value < left.value;

    steps.push({
      id: `grow-cmp-${round}-${j}`,
      kind: "compare",
      state: createState(working, [j - 1, j], round, round + 1, counters.comparisons, counters.moves, key.id),
      activeTargets: [left.id, key.id],
      message: shouldShift ? "新牌更小，向左越过大牌。" : "位置正好，新牌不用动。",
      codeLine: L_WHILE,
      expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
    });

    if (!shouldShift) break;

    [working[j - 1], working[j]] = [working[j], working[j - 1]];
    counters.moves += 1;
    steps.push({
      id: `grow-move-${round}-${j}`,
      kind: "swap",
      state: createState(working, [j - 1, j], round, round + 1, counters.comparisons, counters.moves, working[j - 1].id),
      activeTargets: [working[j - 1].id, working[j].id],
      message: "大牌让位，新牌往前插。",
      codeLine: L_SHIFT,
    });
  }

  steps.push({
    id: `grow-pass-${round}`,
    kind: "pass",
    state: createState(working, [], round + 1, round + 1, counters.comparisons, counters.moves),
    activeTargets: [],
    message: `第 ${round + 1} 张牌插好了！`,
    codeLine: L_PLACE,
  });
}

export function createInsertionSortGrowSpec(values: readonly number[] = INSERTION_SORT_GROW_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `grow-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];
  const counters = { comparisons: 0, moves: 0 };

  steps.push({
    id: "grow-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0, working[1]?.id),
    activeTargets: [],
    message: "像插扑克牌，一张张插入左边。",
    codeLine: L_LOOP,
  });

  for (let round = 1; round < working.length; round += 1) {
    insertRound(steps, working, round, counters);
  }

  steps.push({
    id: "grow-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), counters.comparisons, counters.moves),
    activeTargets: [],
    message: "完成！全部从小到大排好啦！",
    codeLine: L_END,
  });

  return {
    id: "insertion-sort-grow",
    title: "插入排序 · 左侧有序区慢慢长大",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0, items[1]?.id),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
