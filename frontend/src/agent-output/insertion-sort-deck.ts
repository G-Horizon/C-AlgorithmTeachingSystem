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

export const INSERTION_SORT_DECK_VALUES = [5, 1, 4, 2, 8] as const;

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

function keyPointer(keyId: string): InteractionPointer[] {
  return [{ id: "deck-key", label: "新牌", targetId: keyId, color: "#f97316" }];
}

export function createInsertionSortDeckSpec(values: readonly number[] = INSERTION_SORT_DECK_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `deck-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "deck-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0),
    activeTargets: [],
    message: "像插扑克牌，一张张排好。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;

    steps.push({
      id: `deck-pick-${i}`,
      kind: "pass",
      state: createState(working, [i], i, i + 1, comparisons, moves, keyPointer(keyId)),
      activeTargets: [keyId],
      message: `抽出新牌 ${working[i].value}，向左找位。`,
      codeLine: L_KEY,
    });

    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      const keyIdAtJ = key.id;
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `deck-compare-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, keyPointer(keyIdAtJ)),
        activeTargets: [left.id, keyIdAtJ],
        message: shouldShift ? `${left.value} 比新牌大，往右推。` : `${left.value} 更小，位置正好。`,
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `deck-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, keyPointer(keyIdAtJ)),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌让位，新牌前插。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `deck-placed-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, moves),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好了！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "deck-complete",
    kind: "complete",
    state: createState(working, [], working.length, working.length, comparisons, moves),
    activeTargets: [],
    message: "完成！扑克牌从小到大排好！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-deck",
    title: "插入排序 · 扑克牌入列",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
