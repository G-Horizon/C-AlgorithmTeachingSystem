import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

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

export const INSERTION_SORT_DEMO_VALUES = [3, 1, 4, 2];

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  keyId: string,
  round: number,
  comparisons: number,
  moves: number,
  keyLabel = "新牌",
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: [{ id: "key", label: keyLabel, targetId: keyId, color: "#f97316" }],
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortSpec(values: readonly number[] = INSERTION_SORT_DEMO_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `insert-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "insert-ready",
      kind: "ready",
      state: createState(working, [], 1, working[0].id, 1, 0, 0, "起点"),
      activeTargets: [working[0].id],
      message: "先看最左1张牌，它已排好。",
      codeLine: 1,
    },
  ];

  let comparisons = 0;
  let moves = 0;

  for (let i = 1; i < working.length; i += 1) {
    const keyValue = working[i].value;
    const keyId = working[i].id;
    comparisons += 1;

    steps.push({
      id: `insert-pick-${i}`,
      kind: "compare",
      state: createState(working, [i - 1, i], i, keyId, i, comparisons, moves),
      activeTargets: [working[i - 1].id, keyId],
      message: `抽出第${i + 1}张牌${keyValue}，准备插入。`,
      codeLine: 2,
    });

    let j = i - 1;
    while (j >= 0 && working[j].value > keyValue) {
      const big = working[j];
      working[j + 1] = { ...big };
      working[j] = { id: keyId, value: keyValue };
      comparisons += 1;
      moves += 1;
      steps.push({
        id: `insert-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, keyId, i, comparisons, moves),
        activeTargets: [big.id, keyId],
        message: `${big.value}比${keyValue}大，向右挪一格。`,
        codeLine: 5,
        expectedAction: { type: "drag", target: keyId },
      });
      j -= 1;
    }

    if (j >= 0) {
      comparisons += 1;
      steps.push({
        id: `insert-stop-${i}`,
        kind: "compare",
        state: createState(working, [j], i, keyId, i, comparisons, moves),
        activeTargets: [working[j].id],
        message: `${working[j].value}比${keyValue}小，这里停下。`,
        codeLine: 4,
      });
    }

    steps.push({
      id: `insert-place-${i}`,
      kind: "pass",
      state: createState(working, [j + 1], i + 1, keyId, i, comparisons, moves),
      activeTargets: [keyId],
      message: `${keyValue}插入到位，有序区变长。`,
      codeLine: 8,
    });
  }

  steps.push({
    id: "insert-complete",
    kind: "complete",
    state: createState(working, [], working.length, "", working.length - 1, comparisons, moves),
    activeTargets: [],
    message: "完成！所有牌从小到大排好。",
    codeLine: 9,
  });

  return {
    id: "insertion-sort-dragshift",
    title: "插入排序 · 抽牌插牌",
    renderer: "sequence",
    initialState: createState(items, [], 1, items[0].id, 1, 0, 0, "起点"),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
