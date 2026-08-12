import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "cin >> n;",
  "for (int i = 0; i < n; i++) cin >> a[i];",
  "int swaps = 0;",
  "for (int i = 0; i < n - 1; i++) {",
  "    for (int j = 0; j < n - 1 - i; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            swaps++;",
  "        }",
  "    }",
  "}",
  "for (int i = 0; i < n; i++) cout << a[i] << \" \";",
  "cout << endl;",
  "cout << swaps << endl;",
];

const L_LOOP = 4;
const L_INNER = 5;
const L_IF = 6;
const L_SWAP = 7;
const L_COUNT = 8;
const L_OUTPUT_COUNT = 14;

export const BUBBLE_SORT_TOTAL_SWAPS_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedFrom: number,
  round: number,
  swaps: number,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    meta: { "轮次": round, "交换": swaps },
  };
}

export function createBubbleSortTotalSwapsSpec(values: readonly number[] = BUBBLE_SORT_TOTAL_SWAPS_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bubble-total-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "bubble-total-ready",
      kind: "ready",
      state: createState(working, [], working.length, 1, 0),
      activeTargets: [],
      message: "排队开始，从最左看起。",
      codeLine: L_LOOP,
    },
  ];

  let swaps = 0;

  for (let round = 0; round < working.length - 1; round += 1) {
    for (let index = 0; index < working.length - 1 - round; index += 1) {
      const left = working[index];
      const right = working[index + 1];
      const shouldSwap = left.value > right.value;
      steps.push({
        id: `bubble-total-compare-${round}-${index}`,
        kind: "compare",
        state: createState(working, [index, index + 1], working.length - round, round + 1, swaps),
        activeTargets: [left.id, right.id],
        message: shouldSwap ? "左边更大，向右交换。" : "顺序正确，这对不动。",
        codeLine: L_IF,
        expectedAction: shouldSwap ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldSwap) {
        [working[index], working[index + 1]] = [working[index + 1], working[index]];
        swaps += 1;
        steps.push({
          id: `bubble-total-swap-${round}-${index}`,
          kind: "swap",
          state: createState(working, [index, index + 1], working.length - round, round + 1, swaps),
          activeTargets: [working[index].id, working[index + 1].id],
          message: "交换成功，次数加一！",
          codeLine: L_COUNT,
        });
      }
    }

    steps.push({
      id: `bubble-total-pass-${round}`,
      kind: "pass",
      state: createState(working, [], working.length - 1 - round, round + 1, swaps),
      activeTargets: [],
      message: "本轮完成，最大数就位。",
      codeLine: L_LOOP,
    });
  }

  steps.push({
    id: "bubble-total-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), swaps),
    activeTargets: [],
    message: `排好啦！交换 ${swaps} 次。`,
    codeLine: L_OUTPUT_COUNT,
  });

  return {
    id: "bubble-sort-total-swaps",
    title: "冒泡排序 · 统计交换",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
