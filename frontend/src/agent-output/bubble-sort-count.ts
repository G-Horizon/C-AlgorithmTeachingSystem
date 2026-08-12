import type { InteractionPointer, InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "#include <bits/stdc++.h>",
  "using namespace std;",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    vector<int> a(n);",
  "    for (int i = 0; i < n; i++) cin >> a[i];",
  "    int cnt = 0;",
  "    for (int round = 0; round < n - 1; round++) {",
  "        bool changed = false;",
  "        for (int j = 0; j < n - 1 - round; j++) {",
  "            if (a[j] > a[j + 1]) {",
  "                swap(a[j], a[j + 1]);",
  "                cnt++;",
  "                changed = true;",
  "            }",
  "        }",
  "        if (!changed) break;",
  "    }",
  "    for (int i = 0; i < n; i++) cout << a[i] << (i + 1 == n ? '\\n' : ' ');",
  "    cout << cnt << endl;",
  "    return 0;",
  "}",
];

const L_READY = 8;
const L_INNER = 11;
const L_IF = 12;
const L_SWAP = 13;
const L_BREAK = 18;
const L_LOOP = 9;
const L_OUTPUT = 21;

export const BUBBLE_SORT_COUNT_DEMO_VALUES = [5, 1, 4, 2, 8] as const;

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
  pointers: InteractionPointer[] = [],
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedFrom,
    pointers,
    meta: { "第": round, "比较": comparisons, "交换": swaps },
  };
}

export function createBubbleSortCountSpec(values: readonly number[] = BUBBLE_SORT_COUNT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bsc-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let swaps = 0;

  steps.push({
    id: "bsc-ready",
    kind: "ready",
    state: createState(working, [], working.length, 1, 0, 0),
    activeTargets: [],
    message: "每轮把相邻两数比大小。",
    codeLine: L_READY,
  });

  for (let round = 0; round < working.length - 1; round += 1) {
    let changed = false;
    for (let index = 0; index < working.length - 1 - round; index += 1) {
      const left = working[index];
      const right = working[index + 1];
      comparisons += 1;
      const shouldSwap = left.value > right.value;

      steps.push({
        id: `bsc-compare-${round}-${index}`,
        kind: "compare",
        state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
        activeTargets: [left.id, right.id],
        message: shouldSwap ? "左边更大，向右交换。" : "顺序正确，保持不动。",
        codeLine: L_IF,
        expectedAction: shouldSwap ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (shouldSwap) {
        [working[index], working[index + 1]] = [working[index + 1], working[index]];
        swaps += 1;
        changed = true;
        steps.push({
          id: `bsc-swap-${round}-${index}`,
          kind: "swap",
          state: createState(working, [index, index + 1], working.length - round, round + 1, comparisons, swaps),
          activeTargets: [working[index].id, working[index + 1].id],
          message: "交换一次，大数向右冒泡。",
          codeLine: L_SWAP,
        });
      }
    }

    steps.push({
      id: `bsc-pass-${round}`,
      kind: "pass",
      state: createState(working, [], working.length - 1 - round, round + 1, comparisons, swaps),
      activeTargets: [],
      message: "这一轮完成，右侧已就位。",
      codeLine: changed ? L_LOOP : L_BREAK,
    });

    if (!changed) break;
  }

  steps.push({
    id: "bsc-complete",
    kind: "complete",
    state: createState(working, [], 0, Math.max(1, working.length - 1), comparisons, swaps),
    activeTargets: [],
    message: "完成！交换次数共 " + String(swaps) + " 次。",
    codeLine: L_OUTPUT,
  });

  return {
    id: "bubble-sort-count",
    title: "冒泡排序 · 统计交换次数",
    renderer: "sequence",
    initialState: createState(items, [], items.length, 1, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
