import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../../../interactionSpec";

const CODE = [
  "int b[6][10];",
  "int c[6] = {0};",
  "for (int i = 0; i < n; i++) {",
  "    int t = a[i] / 10;",
  "    b[t][c[t]++] = a[i];",
  "}",
  "int k = 0;",
  "for (int t = 0; t < 6; t++) {",
  "    for (int j = 0; j < c[t]; j++)",
  "        a[k++] = b[t][j];",
  "}",
].join("\n");

const L_LOOP = 3;
const L_BUCKET = 4;
const L_PUT = 5;
const L_DUMP = 8;
const L_OUT = 10;

export const BUCKET_SORT_VALUES: readonly number[] = [41, 12, 3, 25, 46, 54, 9, 37, 28];

function cloneItems(items: SequenceItem[]): SequenceItem[] {
  return items.map((item) => ({ ...item }));
}

function bucketOf(value: number): number {
  return Math.floor(value / 10);
}

function createState(
  items: SequenceItem[],
  activeIndices: number[],
  sortedTo: number,
  round: number,
  comparisons: number,
  swaps: number,
  pointerTarget: string | null,
  pointerLabel: string,
): SequenceState {
  return {
    items: cloneItems(items),
    activeIndices,
    sortedTo,
    pointers: pointerTarget
      ? [{ id: "bucket-arrow", label: pointerLabel, targetId: pointerTarget, color: "#f97316" }]
      : [],
    meta: { "第": round, "比较": comparisons, "交换": swaps },
  };
}

export function createBucketSortSpec(values: readonly number[] = BUCKET_SORT_VALUES): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `bucket-${index}`, value }));
  const working = cloneItems(items);
  const steps: InteractionStep<SequenceState>[] = [];

  let comparisons = 0;
  let swaps = 0;

  steps.push({
    id: "bucket-ready",
    kind: "ready",
    state: createState(working, [], 0, 1, 0, 0, null, ""),
    activeTargets: [],
    message: "看十位，把数放进对应桶。",
    codeLine: L_LOOP,
  });

  for (let i = 0; i < working.length; i += 1) {
    const curId = working[i].id;
    const curValue = working[i].value;
    const curBucket = bucketOf(curValue);
    const round = i + 1;

    comparisons += 1;

    const toCross: number[] = [];
    for (let j = i - 1; j >= 0; j -= 1) {
      if (bucketOf(working[j].value) > curBucket) toCross.push(j);
    }

    if (toCross.length === 0) {
      steps.push({
        id: `bucket-select-${i}`,
        kind: "compare",
        state: createState(working, [i], i, round, comparisons, swaps, curId, `桶${curBucket}`),
        activeTargets: [curId],
        message: `${curValue} 十位是 ${curBucket}，点它进桶${curBucket}。`,
        codeLine: L_BUCKET,
        expectedAction: { type: "select", target: curId },
      });
      steps.push({
        id: `bucket-pass-${i}`,
        kind: "pass",
        state: createState(working, [], i + 1, round, comparisons, swaps, curId, `桶${curBucket}`),
        activeTargets: [],
        message: `${curValue} 进桶${curBucket}，就位。`,
        codeLine: L_PUT,
      });
    } else {
      for (const j of toCross) {
        const partner = working[j];
        const curIndex = j + 1;
        comparisons += 1;
        steps.push({
          id: `bucket-compare-${i}-${j}`,
          kind: "compare",
          state: createState(working, [j, curIndex], i, round, comparisons, swaps, curId, `桶${curBucket}`),
          activeTargets: [partner.id, curId],
          message: `${curValue} 是桶${curBucket}，拖它越过${partner.value}。`,
          codeLine: L_PUT,
          expectedAction: { type: "swap", target: curId },
        });
        [working[j], working[curIndex]] = [working[curIndex], working[j]];
        swaps += 1;
        steps.push({
          id: `bucket-move-${i}-${j}`,
          kind: "swap",
          state: createState(working, [j, curIndex], i, round, comparisons, swaps, curId, `桶${curBucket}`),
          activeTargets: [working[j].id, working[curIndex].id],
          message: `${curValue} 向左走一步。`,
          codeLine: L_PUT,
        });
      }
      steps.push({
        id: `bucket-pass-${i}`,
        kind: "pass",
        state: createState(working, [], i + 1, round, comparisons, swaps, null, ""),
        activeTargets: [],
        message: `${curValue} 进桶${curBucket}，就位。`,
        codeLine: L_PUT,
      });
    }
  }

  steps.push({
    id: "bucket-dump",
    kind: "pass",
    state: createState(working, [], working.length, working.length, comparisons, swaps, null, ""),
    activeTargets: [],
    message: "桶里已排队，倒出来全排好！",
    codeLine: L_DUMP,
  });

  steps.push({
    id: "bucket-complete",
    kind: "complete",
    state: createState(working, [], working.length, working.length, comparisons, swaps, null, ""),
    activeTargets: [],
    message: "完成！分桶归类真好用！",
    codeLine: L_OUT,
  });

  return {
    id: "bucket-sort-sequence",
    title: "桶排序 · 分桶归类",
    renderer: "sequence",
    initialState: createState(items, [], 0, 1, 0, 0, null, ""),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
