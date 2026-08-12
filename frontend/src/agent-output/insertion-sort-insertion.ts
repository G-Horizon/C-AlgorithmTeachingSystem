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
const L_PICK = 2;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;
const L_DONE = 9;

export const INSERTION_SORT_INSERTION_DEMO_VALUES = [5, 2, 4, 1, 3] as const;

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
  keyId?: string,
): SequenceState {
  const pointers: InteractionPointer[] = keyId
    ? [{ id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" }]
    : [];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortInsertionSpec(
  values: readonly number[] = INSERTION_SORT_INSERTION_DEMO_VALUES,
): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `is-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "is-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0),
    activeTargets: [],
    message: "第一张牌已排好，先放左手。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i];

    steps.push({
      id: `is-pick-${i}`,
      kind: "compare",
      state: createState(working, [i], i, i + 1, comparisons, moves, key.id),
      activeTargets: [key.id],
      message: `拿起第 ${i + 1} 张牌，往左找位置。`,
      codeLine: L_PICK,
      expectedAction: { type: "select", target: key.id },
    });

    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const current = working[j];
      comparisons += 1;
      const shouldShift = current.value < left.value;

      steps.push({
        id: `is-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, current.id),
        activeTargets: [left.id, current.id],
        message: shouldShift ? "左边更大，让位右移。" : "位置正好，插在这即可。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (!shouldShift) break;

      [working[j - 1], working[j]] = [working[j], working[j - 1]];
      moves += 1;
      steps.push({
        id: `is-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, working[j - 1].id),
        activeTargets: [working[j - 1].id, working[j].id],
        message: "大牌右移，让出新牌位置。",
        codeLine: L_SHIFT,
      });
    }

    steps.push({
      id: `is-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, moves),
      activeTargets: [],
      message: i === working.length - 1 ? "第 5 张插好，全部有序。" : `第 ${i + 1} 张插好，左边有序。`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "is-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！全部从小到大排好！",
    codeLine: L_DONE,
  });

  return {
    id: "insertion-sort-insertion",
    title: "插入排序 · 插扑克牌",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
