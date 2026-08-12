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

export const INSERTION_CARDSORT_DEMO_VALUES = [4, 2, 5, 1, 3] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  round: number,
  comparisons: number,
  swaps: number,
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
    meta: { "第": round, "比较": comparisons, "移动": swaps },
  };
}

export function createInsertionSortCardsortSpec(values: readonly number[] = INSERTION_CARDSORT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `card-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let swaps = 0;

  steps.push({
    id: "cardsort-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0),
    activeTargets: [],
    message: "像插扑克牌，一张张插好。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i];

    steps.push({
      id: `cardsort-pick-${i}`,
      kind: "compare",
      state: createState(working, [i], i, i + 1, comparisons, swaps, key.id),
      activeTargets: [key.id],
      message: `拿起第 ${i + 1} 张新牌 ${key.value}。`,
      codeLine: L_PICK,
      expectedAction: { type: "select", target: key.id },
    });

    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const current = working[j];
      comparisons += 1;
      const shouldShift = current.value < left.value;

      steps.push({
        id: `cardsort-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i + 1, comparisons, swaps, current.id),
        activeTargets: [left.id, current.id],
        message: shouldShift ? `${left.value} 比 ${current.value} 大，向右推。` : `${left.value} 比 ${current.value} 小，位置正确。`,
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        swaps += 1;
        steps.push({
          id: `cardsort-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i + 1, comparisons, swaps, working[j - 1].id),
          activeTargets: [working[j - 1].id, working[j].id],
          message: `大牌让位，${current.value} 前插。`,
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `cardsort-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, swaps),
      activeTargets: [],
      message: i === working.length - 1 ? "第 5 张插好，全部有序。" : `第 ${i + 1} 张插好，左边有序。`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "cardsort-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: "完成！牌从小到大排好啦！",
    codeLine: L_DONE,
  });

  return {
    id: "insertion-sort-cardsort",
    title: "插入排序 · 插牌实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
