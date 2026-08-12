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

export const INSERTION_DEMO_VALUES = [4, 2, 5, 1, 3] as const;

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
  keyPointer: InteractionPointer,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: [keyPointer],
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortDemoSpec(values: readonly number[] = INSERTION_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `demo-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  const keyPointer = (keyId: string): InteractionPointer => ({ id: "key", label: "新牌", targetId: keyId, color: "#f97316" });

  steps.push({
    id: "demo-ready",
    kind: "ready",
    state: createState(working, [], 1, 0, 0, 0, keyPointer(working[1].id)),
    activeTargets: [],
    message: "像插扑克牌，抽出一张新牌。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;
    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `demo-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i, comparisons, moves, keyPointer(keyId)),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "新牌更小，大牌要右移。" : "位置正好，新牌落下。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `demo-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i, comparisons, moves, keyPointer(keyId)),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "新牌左移，插到大牌前面。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `demo-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, moves, keyPointer(keyId)),
      activeTargets: [],
      message: `第 ${i + 1} 张牌插好啦！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "demo-complete",
    kind: "complete",
    state: createState(working, [], working.length, working.length - 1, comparisons, moves, keyPointer(working[working.length - 1].id)),
    activeTargets: [],
    message: "完成！全部从小到大队好啦！",
    codeLine: L_END,
  });

  return {
    id: "insertion-sort-demo",
    title: "插入排序 · 扑克插牌实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, 0, 0, 0, keyPointer(items[1].id)),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
