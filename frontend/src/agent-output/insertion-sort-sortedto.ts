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

export const INSERTION_SORT_ZONE_VALUES = [5, 1, 4, 2, 8] as const;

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
  const pointers: InteractionPointer[] = [{ id: "key", label: "新牌", targetId: keyId, color: "#f97316" }];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortSortedToSpec(values: readonly number[] = INSERTION_SORT_ZONE_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `card-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "zone-ready",
    kind: "ready",
    state: createState(working, [], 1, "card-0", 1, 0, 0),
    activeTargets: [],
    message: "左区已排好，一张张插新牌。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = `card-${i}`;
    let j = i;

    while (j >= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `zone-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, key.id, i + 1, comparisons, moves),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "新牌更小，向左插一格。" : "位置正好，不需要再左移。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `zone-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, key.id, i + 1, comparisons, moves),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌让位，新牌前进一格。",
          codeLine: L_SHIFT,
        });
        j -= 1;
      } else {
        break;
      }
    }

    steps.push({
      id: `zone-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, keyId, i + 1, comparisons, moves),
      activeTargets: [],
      message: `第 ${i + 1} 张插好，左区变长！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "zone-complete",
    kind: "complete",
    state: createState(working, [], working.length, "card-0", working.length, comparisons, moves),
    activeTargets: [],
    message: "完成！整行从小到大排好啦！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-sortedto",
    title: "插入排序 · 左区已排序（sortedTo）",
    renderer: "sequence",
    initialState: createState(items, [], 1, "card-0", 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
