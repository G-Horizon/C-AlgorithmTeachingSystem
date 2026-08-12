import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "for (int i = 0; i < n - 1; i++) {",
  "    for (int j = 0; j < n - 1 - i; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            swaps++;",
  "        }",
  "    }",
  "}",
  "for (int i = 0; i < n; i++) cout << a[i] << \" \";",
  "cout << swaps;",
];

const L_LOOP = 1;
const L_IF = 3;
const L_SWAP = 4;
const L_COUNT = 5;
const L_PASS = 2;
const L_OUTPUT = 9;

export const BUBBLE_SORT_SWAP_OUTPUT_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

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

export function createBubbleSortSwapOutputSpec(
  values: readonly number[] = BUBBLE_SORT_SWAP_OUTPUT_DEMO_VALUES,
): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bso-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "bso-ready",
      kind: "ready",
      state: createState(working, [], working.length, 1, 0, 0),
      activeTargets: [],
      message: "冒泡排序开始，数交换次数。",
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
        id: `bso-compare-${round}-${index}`,
        kind: "compare",
        state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
        activeTargets: [left.id, right.id],
        message: shouldSwap ? "左边更大，拖它越过右边。" : "顺序正确，这对不动。",
        codeLine: L_IF,
        expectedAction: shouldSwap ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldSwap) {
        [working[index], working[index + 1]] = [working[index + 1], working[index]];
        swaps += 1;
        changed = true;
        steps.push({
          id: `bso-swap-${round}-${index}`,
          kind: "swap",
          state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
          activeTargets: [working[index].id, working[index + 1].id],
          message: "已交换，次数加一！",
          codeLine: L_COUNT,
        });
      }
    }

    steps.push({
      id: `bso-pass-${round}`,
      kind: "pass",
      state: createState(working, [], working.length - 1 - round, round + 1, comparisons, swaps),
      activeTargets: [],
      message: "这轮完成，最大数已就位。",
      codeLine: changed ? L_LOOP : L_PASS,
    });

    if (!changed) break;
  }

  steps.push({
    id: "bso-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: `完成！交换 ${swaps} 次。`,
    codeLine: L_OUTPUT,
  });

  return {
    id: "bubble-sort-swap-output",
    title: "冒泡排序 · 统计交换",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
