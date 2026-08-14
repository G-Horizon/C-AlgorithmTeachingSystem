import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../../../interactionSpec";

const CODE = [
  "#include <iostream>",
  "using namespace std;",
  "",
  "int a[205];",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    for (int i = 0; i < n; i++) cin >> a[i];",
  "    for (int i = 1; i < n; i++) {",
  "        int key = a[i];",
  "        int j = i - 1;",
  "        while (j >= 0 && a[j] > key) {",
  "            a[j + 1] = a[j];",
  "            j--;",
  "        }",
  "        a[j + 1] = key;",
  "    }",
  "    for (int i = 0; i < n; i++) {",
  "        if (i) cout << \" \";",
  "        cout << a[i];",
  "    }",
  "    cout << endl;",
  "    return 0;",
  "}",
].join("\n");

const L_LOOP = 10;
const L_KEY = 11;
const L_WHILE = 13;
const L_SHIFT = 14;
const L_INSERT = 17;
const L_OUTPUT = 19;

function cloneItems(items: SequenceItem[]): SequenceItem[] {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  keyId: string | null,
  round: number,
  comparisons: number,
  moves: number,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: keyId ? [{ id: "insert-key-pointer", label: "新牌", targetId: keyId, color: "#f97316" }] : [],
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export const INSERTION_SORT_VALUES: readonly number[] = [5, 1, 4, 2, 8];

export function createInsertionSortSpec(values: readonly number[] = INSERTION_SORT_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `insert-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "insert-ready",
    kind: "ready",
    state: createState(working, [], 1, null, 1, 0, 0),
    activeTargets: [],
    message: "从第二张起，每张都插到前面去。",
    codeLine: L_LOOP,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyId = working[i].id;
    const keyValue = working[i].value;

    let j = i - 1;
    while (j >= 0 && working[j].value > keyValue) {
      comparisons += 1;
      const bigger = working[j];
      steps.push({
        id: `insert-compare-shift-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, j + 1], i, keyId, i, comparisons, moves),
        activeTargets: [bigger.id, keyId],
        message: `${bigger.value} 比新牌大，拖新牌左移。`,
        codeLine: L_WHILE,
        expectedAction: { type: "swap", target: keyId },
      });

      working[j] = working[j + 1];
      working[j + 1] = bigger;
      moves += 1;

      steps.push({
        id: `insert-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, keyId, i, comparisons, moves),
        activeTargets: [bigger.id, keyId],
        message: `把 ${bigger.value} 右移一格。`,
        codeLine: L_SHIFT,
      });

      j -= 1;
    }

    if (j >= 0) {
      comparisons += 1;
      const left = working[j];
      steps.push({
        id: `insert-compare-keep-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, j + 1], i, keyId, i, comparisons, moves),
        activeTargets: [left.id, keyId],
        message: `${left.value} 比新牌小，停在这。`,
        codeLine: L_WHILE,
        expectedAction: { type: "keep" },
      });
    }

    steps.push({
      id: `insert-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, null, i, comparisons, moves),
      activeTargets: [],
      message: `新牌 ${keyValue} 归位，前 ${i + 1} 个排好。`,
      codeLine: L_INSERT,
    });
  }

  steps.push({
    id: "insert-complete",
    kind: "complete",
    state: createState(working, [], working.length, null, working.length - 1, comparisons, moves),
    activeTargets: [],
    message: "完成！数组已经从小到大排好。",
    codeLine: L_OUTPUT,
  });

  return {
    id: "insertion-sort",
    title: "插入排序 · 手写",
    renderer: "sequence",
    initialState: createState(items, [], 1, null, 1, 0, 0),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
