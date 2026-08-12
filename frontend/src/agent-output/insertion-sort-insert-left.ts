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
const L_KEY = 2;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;

export const INSERT_SORT_INSERT_LEFT_VALUES = [4, 2, 5, 1, 3] as const;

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

export function createInsertSortInsertLeftSpec(values: readonly number[] = INSERT_SORT_INSERT_LEFT_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `il-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  const keyPointer = (targetId: string): InteractionPointer[] => [
    { id: "il-key", label: "新牌", targetId, color: "#f97316" },
  ];

  steps.push({
    id: "il-ready",
    kind: "ready",
    state: createState(working, [], 1, 0, 0, 0, keyPointer(working[1].id)),
    activeTargets: [],
    message: "抽一张新牌，插进左边。",
    codeLine: L_KEY,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;
    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `il-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, moves, keyPointer(keyId)),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "左牌更大，往右让位。" : "位置刚好，新牌落下。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `il-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i, comparisons, moves, keyPointer(keyId)),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌让位，新牌前插。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `il-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, moves, keyPointer(keyId)),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好啦！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "il-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！全部从小到大排好啦！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-insert-left",
    title: "插入排序 · 新牌插左边实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, 0, 0, 0, keyPointer(items[1].id)),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
