import type { InteractionPointer, InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "void insertionSort(int a[], int n) {",
  "    for (int i = 1; i < n; i++) {",
  "        int key = a[i];",
  "        int j = i - 1;",
  "        while (j >= 0 && a[j] > key) {",
  "            a[j + 1] = a[j];",
  "            j--;",
  "        }",
  "        a[j + 1] = key;",
  "    }",
  "}",
];

const L_ROUND = 2;
const L_WHILE = 5;
const L_SHIFT = 6;
const L_PLACE = 9;
const L_END = 11;

export const INSERTION_PLAY_VALUES = [6, 3, 5, 2, 4] as const;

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

function keyPointer(keyId: string): InteractionPointer {
  return { id: "key", label: "新牌", targetId: keyId, color: "#f97316" };
}

export function createInsertionSortPlaySpec(values: readonly number[] = INSERTION_PLAY_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `play-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "play-ready",
    kind: "ready",
    state: createState(working, [], 1, 0, 0, 0, [keyPointer(working[1].id)]),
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
        id: `play-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, moves, [keyPointer(keyId)]),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "左边的牌更大，往右推。" : "位置正好，新牌落下。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `play-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i, comparisons, moves, [keyPointer(keyId)]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌右移，空出位置。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `play-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, moves, [keyPointer(keyId)]),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好啦！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "play-complete",
    kind: "complete",
    state: createState(working, [], working.length, working.length - 1, comparisons, moves, [keyPointer(working[working.length - 1].id)]),
    activeTargets: [],
    message: "完成！全部从小到大排好！",
    codeLine: L_END,
  });

  return {
    id: "insertion-sort-play",
    title: "插入排序 · 扑克插牌练习",
    renderer: "sequence",
    initialState: createState(items, [], 1, 0, 0, 0, [keyPointer(items[1].id)]),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
