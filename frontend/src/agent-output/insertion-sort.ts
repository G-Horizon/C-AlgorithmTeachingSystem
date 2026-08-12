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

export const INSERTION_SORT_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedFrom: number,
  insertion: number,
  comparisons: number,
  swaps: number,
  pointers: InteractionPointer[] = [],
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    pointers,
    meta: { "第": insertion, "比较": comparisons, "交换": swaps },
  };
}

export function createInsertionSortSpec(values: readonly number[] = INSERTION_SORT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `insert-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let swaps = 0;

  steps.push({
    id: "insert-ready",
    kind: "ready",
    state: createState(working, [], working.length, 1, 0, 0),
    activeTargets: [],
    message: "像插扑克牌，一张张插进左边。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `insert-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], working.length, i, comparisons, swaps, [
          { id: "key-pointer", label: "新牌", targetId: key.id, color: "#f97316" },
        ]),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "把更大的牌往右推。" : "位置正好，不再往左。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        swaps += 1;
        steps.push({
          id: `insert-swap-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], working.length, i, comparisons, swaps, [
            { id: "key-pointer", label: "新牌", targetId: working[j - 1].id, color: "#f97316" },
          ]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌让位，小牌前插。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `insert-pass-${i}`,
      kind: "pass",
      state: createState(working, [], working.length, i, comparisons, swaps),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好了！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "insert-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: "完成！全部从小到大排好啦！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-sequence",
    title: "插入排序 · 序列交互模板",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
