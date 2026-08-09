import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "./interactionSpec";

const CODE = [
  "for (int round = 0; round < n - 1; round++) {",
  "    bool changed = false;",
  "    for (int j = 0; j < n - 1 - round; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            changed = true;",
  "        }",
  "    }",
  "    if (!changed) break;",
  "}",
];

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(items: SequenceItem[], activeIndices: number[], sortedFrom: number, round: number, comparisons: number, swaps: number): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    meta: { "第": round, "比较": comparisons, "交换": swaps },
  };
}

export function createBubbleSortSpec(values: readonly number[]): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bubble-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "bubble-ready",
      kind: "ready",
      state: createState(working, [], working.length, 1, 0, 0),
      activeTargets: [],
      message: "先找相邻的一对数字。",
      codeLine: 1,
    },
  ];

  let comparisons = 0;
  let swaps = 0;

  for (let round = 0; round < working.length - 1; round += 1) {
    let changed = false;
    for (let index = 0; index < working.length - 1 - round; index += 1) {
      const left = working[index];
      const right = working[index + 1];
      comparisons += 1;
      const shouldSwap = left.value > right.value;
      steps.push({
        id: `bubble-compare-${round}-${index}`,
        kind: "compare",
        state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
        activeTargets: [left.id, right.id],
        message: shouldSwap ? "左边更大，向右交换。" : "顺序正确，保持不动。",
        codeLine: 4,
        expectedAction: shouldSwap ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldSwap) {
        [working[index], working[index + 1]] = [working[index + 1], working[index]];
        swaps += 1;
        changed = true;
        steps.push({
          id: `bubble-swap-${round}-${index}`,
          kind: "swap",
          state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
          activeTargets: [working[index].id, working[index + 1].id],
          message: "大数向右冒泡。",
          codeLine: 5,
        });
      }
    }

    steps.push({
      id: `bubble-pass-${round}`,
      kind: "pass",
      state: createState(working, [], working.length - 1 - round, round + 1, comparisons, swaps),
      activeTargets: [],
      message: "这一轮完成，右侧已就位。",
      codeLine: changed ? 1 : 8,
    });

    if (!changed) break;
  }

  steps.push({
    id: "bubble-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: "完成！数组已经从小到大排列。",
    codeLine: 10,
  });

  return {
    id: "bubble-sort-sequence",
    title: "冒泡排序 · 序列交互模板",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
