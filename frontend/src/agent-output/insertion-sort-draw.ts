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
const L_DRAW = 2;
const L_WHILE = 4;
const L_SHIFT = 5;
const L_PLACE = 8;

export const INSERTION_DRAW_VALUES = [6, 3, 5, 2, 4] as const;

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

export function createInsertionSortDrawSpec(values: readonly number[] = INSERTION_DRAW_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `draw-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "draw-ready",
    kind: "ready",
    state: createState(working, [], 1, 1, 0, 0),
    activeTargets: [],
    message: "左手一张牌，摸第二张。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;

    steps.push({
      id: `draw-take-${i}`,
      kind: "compare",
      state: createState(working, [i], i, i + 1, comparisons, moves, [
        { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
      ]),
      activeTargets: [keyId],
      message: `抽到 ${working[i].value}，准备插入。`,
      codeLine: L_DRAW,
    });

    for (let j = i; j >= 1; j -= 1) {
      const left = working[j - 1];
      const key = working[j];
      comparisons += 1;
      const shouldShift = key.value < left.value;

      steps.push({
        id: `draw-cmp-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, [
          { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
        ]),
        activeTargets: [left.id, key.id],
        message: shouldShift ? "左边更大，把新牌拖过去。" : "左边更小，这里正好落下。",
        codeLine: L_WHILE,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldShift) {
        [working[j - 1], working[j]] = [working[j], working[j - 1]];
        moves += 1;
        steps.push({
          id: `draw-shift-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j - 1, j], i, i + 1, comparisons, moves, [
            { id: "key-pointer", label: "新牌", targetId: keyId, color: "#f97316" },
          ]),
          activeTargets: [working[j - 1].id, working[j].id],
          message: "大牌右移，给新牌腾位。",
          codeLine: L_SHIFT,
        });
      } else {
        break;
      }
    }

    steps.push({
      id: `draw-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i + 1, comparisons, moves),
      activeTargets: [],
      message: `第 ${i + 1} 张插好，左手更长！`,
      codeLine: L_PLACE,
    });
  }

  steps.push({
    id: "draw-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length), comparisons, moves),
    activeTargets: [],
    message: "完成！牌全部从小到大排好！",
    codeLine: L_PLACE,
  });

  return {
    id: "insertion-sort-draw",
    title: "插入排序 · 抽牌插入实验",
    renderer: "sequence",
    initialState: createState(items, [], 1, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
