import type { InteractionPointer, InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../../interactionSpec";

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

const KEY_POINTERS: InteractionPointer[] = [{ id: "insertion-key", label: "新牌", color: "#f97316" }];

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  round: number,
  comparisons: number,
  shifts: number,
  keyId: string | null,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: keyId ? [{ ...KEY_POINTERS[0], targetId: keyId }] : [],
    meta: { "第": round, "比较": comparisons, "移动": shifts },
  };
}

export function createInsertionSortSpec(values: readonly number[] = [2, 5, 4, 6, 1, 3]): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `insertion-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [
    {
      id: "insertion-ready",
      kind: "ready",
      state: createState(working, [], 0, 1, 0, 0, null),
      activeTargets: [],
      message: "把数组从小到大排好，像插扑克牌。",
      codeLine: 1,
    },
  ];

  let comparisons = 0;
  let shifts = 0;

  for (let i = 1; i < working.length; i += 1) {
    const key = working[i].value;
    let keyId = working[i].id;
    let j = i - 1;
    let firstCompare = true;

    while (j >= 0) {
      const left = working[j];
      const right = working[j + 1];
      comparisons += 1;
      const shouldShift = left.value > key;

      steps.push({
        id: `insertion-compare-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, j + 1], i, i, comparisons, shifts, keyId),
        activeTargets: [left.id, right.id],
        message: shouldShift ? `${left.value} 比 ${key} 大，向右移。` : `${left.value} 比 ${key} 小，停在这里。`,
        codeLine: firstCompare ? 2 : 4,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (!shouldShift) break;

      shifts += 1;
      [working[j], working[j + 1]] = [working[j + 1], working[j]];
      keyId = working[j].id;

      steps.push({
        id: `insertion-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, i, comparisons, shifts, keyId),
        activeTargets: [working[j].id, working[j + 1].id],
        message: `${left.value} 右移，给 ${key} 腾位。`,
        codeLine: 5,
      });

      j -= 1;
      firstCompare = false;
    }

    steps.push({
      id: `insertion-pass-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, i, comparisons, shifts, null),
      activeTargets: [],
      message: `新牌 ${key} 就位，左边已排好。`,
      codeLine: 8,
    });
  }

  steps.push({
    id: "insertion-complete",
    kind: "complete",
    state: createState(working, [], working.length, Math.max(1, working.length - 1), comparisons, shifts, null),
    activeTargets: [],
    message: "完成！扑克牌已从小到大排好。",
    codeLine: 9,
  });

  return {
    id: "insertion-sort-sequence",
    title: "插入排序 · 像插扑克牌",
    renderer: "sequence",
    initialState: createState(items, [], 0, 1, 0, 0, null),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
