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

const L_FOR = 1;
const L_KEY = 2;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;
const L_END = 9;

export const INSERTION_SORT_DEMO_VALUES = [3, 5, 1, 4, 2] as const;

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
  keyId: string | null,
): SequenceState {
  const pointers: InteractionPointer[] = keyId
    ? [{ id: "key", label: "新牌", targetId: keyId, color: "#f97316" }]
    : [];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortSpec(values: readonly number[] = INSERTION_SORT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `ins-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "ins-ready",
    kind: "ready",
    state: createState(working, [], 0, 1, 0, 0, null),
    activeTargets: [],
    message: "像插扑克牌，把新牌往左插。",
    codeLine: L_FOR,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyItem = working[i];
    let j = i - 1;
    let keyIndex = i;

    steps.push({
      id: `ins-pick-${i}`,
      kind: "pass",
      state: createState(working, [i], i, i, comparisons, moves, keyItem.id),
      activeTargets: [keyItem.id],
      message: "第" + String(i) + "轮：左手抽起新牌。",
      codeLine: L_KEY,
    });

    while (j >= 0) {
      const left = working[j];
      comparisons += 1;
      const shouldMove = left.value > keyItem.value;

      steps.push({
        id: `ins-compare-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, keyIndex], i, i, comparisons, moves, keyItem.id),
        activeTargets: [left.id, keyItem.id],
        message: shouldMove ? "左边牌更大，要向右移。" : "左边更小，新牌落位。",
        codeLine: L_WHILE,
        expectedAction: shouldMove ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (!shouldMove) break;

      [working[j], working[j + 1]] = [working[j + 1], working[j]];
      moves += 1;
      keyIndex = j;

      steps.push({
        id: `ins-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, i, comparisons, moves, keyItem.id),
        activeTargets: [working[j].id, working[j + 1].id],
        message: "大牌右移一格。",
        codeLine: L_SHIFT,
      });

      j -= 1;
    }

    steps.push({
      id: `ins-place-${i}`,
      kind: "pass",
      state: createState(working, [keyIndex], i + 1, i, comparisons, moves, keyItem.id),
      activeTargets: [keyItem.id],
      message: "新牌落位，绿区又变长。",
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "ins-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, moves, null),
    activeTargets: [],
    message: "完成！所有数已从小到大排好。",
    codeLine: L_END,
  });

  return {
    id: "insertion-sort",
    title: "插入排序 · 像插扑克牌",
    renderer: "sequence",
    initialState: createState(items, [], 0, 1, 0, 0, null),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
