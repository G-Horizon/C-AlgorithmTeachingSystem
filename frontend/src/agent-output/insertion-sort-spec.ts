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

export const INSERTION_SORT_DEMO_VALUES = [4, 2, 5, 3] as const;

function cloneItems(items: SequenceItem[]) {
  return items.map((item) => ({ ...item }));
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  holeIndex: number | null,
  round: number,
  comparisons: number,
  moves: number,
): SequenceState {
  const pointers =
    holeIndex === null ? [] : [{ id: "new-card", label: "新牌", targetId: items[holeIndex].id, color: "#f97316" }];
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers,
    meta: { "第": round, "比较": comparisons, "移动": moves },
  };
}

export function createInsertionSortSpec(values: readonly number[]): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `ins-slot-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];
  let comparisons = 0;
  let moves = 0;

  steps.push({
    id: "ins-ready",
    kind: "ready",
    state: createState(working, [], 0, null, 0, 0, 0),
    activeTargets: [],
    message: "像插扑克牌一样排好数字。",
    codeLine: 1,
  });

  for (let i = 1; i < working.length; i += 1) {
    const keyValue = working[i].value;
    const round = i;
    let hole = i;

    steps.push({
      id: `ins-pick-${i}`,
      kind: "compare",
      state: createState(working, [], i, hole, round, comparisons, moves),
      activeTargets: [],
      message: `抽出新牌 ${keyValue}，向左比。`,
      codeLine: 2,
    });

    let j = i - 1;
    while (j >= 0) {
      comparisons += 1;
      const left = working[j];
      const shouldShift = left.value > keyValue;
      steps.push({
        id: `ins-compare-${i}-${j}`,
        kind: "compare",
        state: createState(working, [j, hole], i, hole, round, comparisons, moves),
        activeTargets: [left.id, working[hole].id],
        message: shouldShift ? `${left.value} 更大，向右让位。` : `${left.value} 不大，停在这里。`,
        codeLine: 4,
        expectedAction: shouldShift ? { type: "swap", target: left.id } : { type: "keep" },
      });

      if (!shouldShift) break;

      moves += 1;
      working[j + 1].value = working[j].value;
      hole = j;
      steps.push({
        id: `ins-shift-${i}-${j}`,
        kind: "swap",
        state: createState(working, [j, j + 1], i, hole, round, comparisons, moves),
        activeTargets: [working[j].id, working[j + 1].id],
        message: `${left.value} 向右让位。`,
        codeLine: 5,
      });
      j -= 1;
    }

    working[hole].value = keyValue;
    steps.push({
      id: `ins-place-${i}`,
      kind: "pass",
      state: createState(working, [], i + 1, null, round, comparisons, moves),
      activeTargets: [],
      message: i + 1 === working.length ? "新牌落位，全部排好！" : `新牌落位，已排 ${i + 1} 张。`,
      codeLine: 8,
    });
  }

  steps.push({
    id: "ins-complete",
    kind: "complete",
    state: createState(working, [], working.length, null, Math.max(1, working.length - 1), comparisons, moves),
    activeTargets: [],
    message: "完成！全部牌从小到大排好。",
    codeLine: 9,
  });

  return {
    id: "insertion-sort-poker-sequence",
    title: "插入排序 · 序列交互模板",
    renderer: "sequence",
    initialState: createState(items, [], 0, null, 0, 0, 0),
    code: CODE.join("\n"),
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
