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

const L_ROUND = 1;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;

export const INSERTION_CARD_DEMO_VALUES = [4, 2, 5, 1, 3] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedFrom: number,
  round: number,
  comparisons: number,
  moves: number,
  pointers: InteractionPointer[] = [],
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    pointers,
    meta: { "轮": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortCardSpec(values: readonly number[] = INSERTION_CARD_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `card-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "card-ready",
    kind: "ready",
    state: createState(working, [], working.length, 0, 0, 0),
    activeTargets: [],
    message: "抽一张新牌，插进左边。",
    codeLine: L_ROUND,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;
    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `card-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], working.length, i, comparisons, moves, [
          { id: "key", label: "新牌", targetId: keyId, color: "#f97316" },
        ]),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "左边更大，把牌往右推。" : "位置刚好，新牌落下。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `card-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], working.length, i, comparisons, moves, [
            { id: "key", label: "新牌", targetId: keyId, color: "#f97316" },
          ]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌右移，给新牌让位。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `card-pass-${i}`,
      kind: "pass",
      state: createState(working, [], working.length, i, comparisons, moves, [
        { id: "key", label: "新牌", targetId: keyId, color: "#f97316" },
      ]),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好啦！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "card-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！所有牌从小到大排好了！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-card",
    title: "插入排序 · 扑克插牌实验",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 0, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
