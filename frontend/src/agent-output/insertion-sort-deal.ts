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

export const INSERTION_DEAL_VALUES = [5, 3, 1, 4, 2] as const;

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

export function createInsertionSortDealSpec(values: readonly number[] = INSERTION_DEAL_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `deal-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "deal-ready",
    kind: "ready",
    state: createState(working, [], 1, 0, 0, 0, [
      { id: "key-pointer", label: "新牌", targetId: working[1].id, color: "#f97316" },
    ]),
    activeTargets: [],
    message: "像插扑克牌，抽一张新牌。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;
    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;
      const isFirst = j === i;

      steps.push({
        id: `deal-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, moves, [
          { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
        ]),
        activeTargets: [left.id, key.id],
        message: shouldShift ? (isFirst ? "新牌比左边的牌小。" : "大牌往右推一格。") : "前面的牌更小，插这儿。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `deal-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i, comparisons, moves, [
            { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
          ]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌右移，新牌跟上去。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `deal-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, moves, [
        { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
      ]),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好啦！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "deal-complete",
    kind: "complete",
    state: createState(working, [], working.length, working.length - 1, comparisons, moves),
    activeTargets: [],
    message: "完成！全部牌从小到大排好！",
    codeLine: L_END,
  });

  return {
    id: "insertion-sort-deal",
    title: "插入排序 · 发牌插牌实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, 0, 0, 0, [
      { id: "key-pointer", label: "新牌", targetId: items[1].id, color: "#f97316" },
    ]),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
