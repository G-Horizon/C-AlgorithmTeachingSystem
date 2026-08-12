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

export const INSERTION_SORT_POKER_HAND_VALUES = [5, 1, 4, 2, 8] as const;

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
  pointers: InteractionPointer[] = [],
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortPokerHandSpec(values: readonly number[] = INSERTION_SORT_POKER_HAND_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `poker-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "poker-hand-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0),
    activeTargets: [],
    message: "左边第一张牌已排好。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i];
    steps.push({
      id: `poker-hand-pick-${i}`,
      kind: "compare",
      state: createState(working, [], i, i + 1, comparisons, moves, [
        { id: "key-pointer", label: "新牌", targetId: key.id, color: "#f97316" },
      ]),
      activeTargets: [key.id],
      message: "摸起新牌，准备插入。",
      codeLine: L_PICK,
    });

    for (let j = i - 1; j >= 0; j -= 1) {
      const left = working[j];
      const keyCard = working[j + 1];
      comparisons += 1;
      const shouldShift = keyCard.value < left.value;
      steps.push({
        id: `poker-hand-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, j + 1], i, i + 1, comparisons, moves, [
          { id: "key-pointer", label: "新牌", targetId: keyCard.id, color: "#f97316" },
        ]),
        activeTargets: [left.id, keyCard.id],
        message: shouldShift ? "左边更大，往右让位。" : "新牌比左边大，停！",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });
      if (!shouldShift) break;

      [working[j], working[j + 1]] = [working[j + 1], working[j]];
      moves += 1;
      steps.push({
        id: `poker-hand-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, i + 1, comparisons, moves, [
          { id: "key-pointer", label: "新牌", targetId: working[j].id, color: "#f97316" },
        ]),
        activeTargets: [working[j].id, working[j + 1].id],
        message: "大牌让位，新牌前插。",
        codeLine: L_SHIFT,
      });
    }

    steps.push({
      id: `poker-hand-place-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, moves),
      activeTargets: [],
      message: "新牌插好，左边有序。",
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "poker-hand-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！扑克牌从小到大。",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-poker-hand",
    title: "插入排序 · 摸牌插牌",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
