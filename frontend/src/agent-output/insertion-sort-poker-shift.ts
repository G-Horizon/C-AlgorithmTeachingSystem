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
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;

export const INSERTION_POKER_SHIFT_VALUES = [5, 3, 8, 1, 6] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  keyId: string,
  round: number,
  comparisons: number,
  moves: number,
): SequenceState {
  const pointers: InteractionPointer[] = [
    { id: "poker-shift-key", label: "新牌", targetId: keyId, color: "#f97316" },
  ];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortPokerShiftSpec(values: readonly number[] = INSERTION_POKER_SHIFT_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `poker-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "poker-shift-ready",
    kind: "ready",
    state: createState(working, [], 1, `poker-1`, 1, 0, 0),
    activeTargets: [],
    message: "抽第二张牌，准备插入。",
    codeLine: L_FOR,
  });

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i];
    let j = i - 1;

    while (j >= 0) {
      const left = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `poker-shift-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, j + 1], i, key.id, i, comparisons, moves),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "新牌更小，大牌右移让位。" : "位置正好，新牌停住。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (!shouldShift) {
        break;
      }

      [working[j], working[j + 1]] = [working[j + 1], working[j]];
      moves += 1;
      steps.push({
        id: `poker-shift-move-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, key.id, i, comparisons, moves),
        activeTargets: [working[j].id, working[j + 1].id],
        message: "大牌向右挪，新牌前移。",
        codeLine: L_SHIFT,
      });
      j -= 1;
    }

    steps.push({
      id: `poker-shift-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, key.id, i, comparisons, moves),
      activeTargets: [],
      message: "新牌落位，左边已有序。",
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "poker-shift-complete",
    kind: "complete",
    state: createState(working, [], working.length, `poker-0`, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！全部从小到大排好！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-poker-shift",
    title: "插入排序 · 抽牌让位实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, `poker-1`, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
