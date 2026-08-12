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

export const INSERTION_POKER_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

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

export function createInsertionSortPokerInsertSpec(values: readonly number[] = INSERTION_POKER_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `poker-insert-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "poker-insert-ready",
    kind: "ready",
    state: createState(working, [], 0, 1, 0, 0),
    activeTargets: [],
    message: "像插扑克牌，一张张插进左边。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i];
    steps.push({
      id: `poker-insert-pick-${i}`,
      kind: "compare",
      state: createState(working, [i], i, i, comparisons, moves, [
        { id: "key-pointer", label: "新牌", targetId: key.id, color: "#f97316" },
      ]),
      activeTargets: [key.id],
      message: "捏起新牌，准备往前比。",
      codeLine: L_KEY,
    });

    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const keyNow = working[j];
      comparisons += 1;
      const shouldShift = keyNow.value < left.value;

      steps.push({
        id: `poker-insert-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, moves, [
          { id: "key-pointer", label: "新牌", targetId: keyNow.id, color: "#f97316" },
        ]),
        activeTargets: [left.id, keyNow.id],
        message: shouldShift ? "左边更大，往前插。" : "位置正好，不用再往前。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `poker-insert-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i, comparisons, moves, [
            { id: "key-pointer", label: "新牌", targetId: working[j - 1].id, color: "#f97316" },
          ]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌右移让位。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `poker-insert-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, moves),
      activeTargets: [],
      message: `第 ${i + 1} 张插好了！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "poker-insert-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！全部从小到大排好啦！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-poker-insert",
    title: "插入排序 · 像插扑克牌",
    renderer: "sequence",
    initialState: createState(items, [], 0, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
