import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "for (int round = 0; round < n - 1; round++) {",
  "    bool changed = false;",
  "    for (int j = 0; j < n - 1 - round; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            swaps++;",
  "            changed = true;",
  "        }",
  "    }",
  "    if (!changed) break;",
  "}",
  "cout << \"交换次数: \" << swaps;",
];

const L_LOOP = 1;
const L_IF = 4;
const L_COUNT = 6;
const L_BREAK = 10;
const L_OUTPUT = 12;

export const BUBBLE_SORT_SWAP_COUNT_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedFrom: number,
  round: number,
  comparisons: number,
  swaps: number,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    meta: { "第": round, "比较": comparisons, "交换": swaps },
  };
}

export function createBubbleSortSwapCountSpec(values: readonly number[] = BUBBLE_SORT_SWAP_COUNT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bubble-swap-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "bubble-swap-ready",
      kind: "ready",
      state: createState(working, [], working.length, 1, 0, 0),
      activeTargets: [],
      message: "从最左开始，看看相邻一对。",
      codeLine: L_LOOP,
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
        id: `bubble-swap-compare-${round}-${index}`,
        kind: "compare",
        state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
        activeTargets: [left.id, right.id],
        message: shouldSwap ? "左边更大，向右交换它。" : "顺序正确，这对不动。",
        codeLine: L_IF,
        expectedAction: shouldSwap ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldSwap) {
        [working[index], working[index + 1]] = [working[index + 1], working[index]];
        swaps += 1;
        changed = true;
        steps.push({
          id: `bubble-swap-count-${round}-${index}`,
          kind: "swap",
          state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
          activeTargets: [working[index].id, working[index + 1].id],
          message: "已交换，次数加一！",
          codeLine: L_COUNT,
        });
      }
    }

    steps.push({
      id: `bubble-swap-pass-${round}`,
      kind: "pass",
      state: createState(working, [], working.length - 1 - round, round + 1, comparisons, swaps),
      activeTargets: [],
      message: "这轮完成，最大数已就位。",
      codeLine: changed ? L_LOOP : L_BREAK,
    });

    if (!changed) break;
  }

  steps.push({
    id: "bubble-swap-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: `完成！数组已排好，交换 ${swaps} 次。`,
    codeLine: L_OUTPUT,
  });

  return {
    id: "bubble-sort-swap-count",
    title: "冒泡排序 · 统计交换",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
