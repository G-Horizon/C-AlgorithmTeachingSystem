import type { InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../../../interactionSpec";

const CODE = [
  "#include <iostream>",
  "using namespace std;",
  "",
  "int a[205], tmp[205];",
  "",
  "void mergeSort(int l, int r) {",
  "    if (l == r) return;",
  "    int mid = (l + r) / 2;",
  "    mergeSort(l, mid);",
  "    mergeSort(mid + 1, r);",
  "    // 合并两个有序段",
  "    int i = l, j = mid + 1, k = l;",
  "    while (i <= mid && j <= r) {",
  "        if (a[i] <= a[j]) tmp[k++] = a[i++];",
  "        else tmp[k++] = a[j++];",
  "    }",
  "    while (i <= mid) tmp[k++] = a[i++];",
  "    while (j <= r) tmp[k++] = a[j++];",
  "    for (int t = l; t <= r; t++) a[t] = tmp[t];",
  "}",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    for (int i = 0; i < n; i++) cin >> a[i];",
  "    mergeSort(0, n - 1);",
  "    for (int i = 0; i < n; i++) {",
  "        if (i) cout << \" \";",
  "        cout << a[i];",
  "    }",
  "    cout << endl;",
  "    return 0;",
  "}",
].join("\n");

const L_DECIDE = 8;
const L_CMP = 14;
const L_TAKE_RIGHT = 15;
const L_DRAIN_LEFT = 17;
const L_DRAIN_RIGHT = 18;
const L_COPY = 19;
const L_CALL = 26;
const L_OUTPUT = 27;

type Step = InteractionStep<SequenceState>;

function cloneItems(items: SequenceItem[]): SequenceItem[] {
  return items.map((item) => ({ ...item }));
}

function makeState(
  work: SequenceItem[],
  activeIndices: number[],
  meta?: Record<string, string | number>,
): SequenceState {
  return { items: cloneItems(work), activeIndices, meta };
}

export const MERGE_SORT_VALUES: readonly number[] = [5, 2, 6, 1, 4, 3];

export function createMergeSortSpec(
  values: readonly number[] = MERGE_SORT_VALUES,
): InteractionSpec<SequenceState> {
  const n = values.length;
  const initial = values.map((value, index) => ({ id: `merge-${index}`, value }));
  const work = cloneItems(initial);
  const steps: Step[] = [];
  let cmp = 0;

  const range = (lo: number, hi: number): number[] => {
    const out: number[] = [];
    for (let i = lo; i < hi; i += 1) out.push(i);
    return out;
  };

  steps.push({
    id: "merge-ready",
    kind: "ready",
    state: makeState(work, [], { 段: n }),
    activeTargets: [],
    message: "先把序列拆到最小，再两两合并。",
    codeLine: L_CALL,
  });

  const emitSplit = (lo: number, hi: number) => {
    if (hi - lo <= 1) return;
    const mid = Math.floor((lo + hi) / 2);
    steps.push({
      id: `merge-split-${lo}-${hi}`,
      kind: "compare",
      state: makeState(work, range(lo, hi), { 拆: hi - lo }),
      activeTargets: range(lo, hi).map((i) => work[i].id),
      message: "点这段，拆成两半。",
      codeLine: L_DECIDE,
      expectedAction: { type: "select", target: work[lo].id },
    });
    emitSplit(lo, mid);
    emitSplit(mid, hi);
  };

  const emitMerge = (lo: number, mid: number, hi: number) => {
    let m = lo;
    let lRem = mid - lo;
    let rRem = hi - mid;
    let placed = 0;

    while (lRem > 0 && rRem > 0) {
      cmp += 1;
      placed += 1;
      const left = work[m];
      const right = work[m + lRem];
      const pair = [m, m + lRem];
      if (left.value <= right.value) {
        steps.push({
          id: `merge-keep-${lo}-${hi}-${placed}`,
          kind: "compare",
          state: makeState(work, pair, { 比: cmp, 并: placed }),
          activeTargets: [left.id, right.id],
          message: `左边 ${left.value} 小，已就位，停在这。`,
          codeLine: L_CMP,
          expectedAction: { type: "keep" },
        });
        m += 1;
        lRem -= 1;
      } else {
        steps.push({
          id: `merge-drag-${lo}-${hi}-${placed}`,
          kind: "compare",
          state: makeState(work, pair, { 比: cmp, 并: placed }),
          activeTargets: [left.id, right.id],
          message: `右边 ${right.value} 小，拖到合并位。`,
          codeLine: L_TAKE_RIGHT,
          expectedAction: { type: "swap", target: right.id },
        });
        const [card] = work.splice(m + lRem, 1);
        work.splice(m, 0, card);
        m += 1;
        rRem -= 1;
      }
    }

    while (lRem > 0) {
      placed += 1;
      const left = work[m];
      steps.push({
        id: `merge-drain-left-${lo}-${hi}-${placed}`,
        kind: "compare",
        state: makeState(work, [m - 1, m], { 比: cmp, 并: placed }),
        activeTargets: [left.id],
        message: `左边 ${left.value} 已就位，停在这。`,
        codeLine: L_DRAIN_LEFT,
        expectedAction: { type: "keep" },
      });
      m += 1;
      lRem -= 1;
    }

    while (rRem > 0) {
      placed += 1;
      const right = work[m];
      steps.push({
        id: `merge-drain-right-${lo}-${hi}-${placed}`,
        kind: "compare",
        state: makeState(work, [m - 1, m], { 比: cmp, 并: placed }),
        activeTargets: [right.id],
        message: `右边 ${right.value} 已就位，停在这。`,
        codeLine: L_DRAIN_RIGHT,
        expectedAction: { type: "keep" },
      });
      m += 1;
      rRem -= 1;
    }

    steps.push({
      id: `merge-pass-${lo}-${hi}`,
      kind: "pass",
      state: makeState(work, range(lo, hi), { 比: cmp }),
      activeTargets: [],
      message: "并好了，这段有序。",
      codeLine: L_COPY,
    });
  };

  const emitMerges = (lo: number, hi: number) => {
    if (hi - lo <= 1) return;
    const mid = Math.floor((lo + hi) / 2);
    emitMerges(lo, mid);
    emitMerges(mid, hi);
    emitMerge(lo, mid, hi);
  };

  emitSplit(0, n);
  emitMerges(0, n);

  steps.push({
    id: "merge-complete",
    kind: "complete",
    state: makeState(work, [], { 比: cmp }),
    activeTargets: [],
    message: "完成！序列从小到大全部排好。",
    codeLine: L_OUTPUT,
  });

  return {
    id: "merge-sort",
    title: "归并排序 · 拆了再并",
    renderer: "sequence",
    initialState: makeState(initial, [], { 段: n }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
