import type { InteractionPointer, InteractionSpec, InteractionStep, SequenceItem, SequenceState } from "../interactionSpec";

const CODE = [
  "#include <iostream>",
  "using namespace std;",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    long long sum = 0;",
  "    for (int i = 0; i < n; i++) {",
  "        int x;",
  "        cin >> x;",
  "        sum += x;",
  "    }",
  "    cout << sum << endl;",
  "    return 0;",
  "}",
].join("\n");

const L_INIT = 7;
const L_READ = 10;
const L_ADD = 11;
const L_OUTPUT = 13;

function cloneItems(items: SequenceItem[]): SequenceItem[] {
  return items.map((item) => ({ ...item }));
}

export function createSumLoopSpec(values: readonly number[]): InteractionSpec<SequenceState> {
  const items = values.map((value, index) => ({ id: `sum-${index}`, value }));
  const steps: InteractionStep<SequenceState>[] = [];

  const snapshot = (active: number[], sum: number, index: number, pointerTarget?: string): SequenceState => {
    const pointers: InteractionPointer[] | undefined = pointerTarget
      ? [{ id: "cursor", label: "读这个", targetId: pointerTarget, color: "#f97316" }]
      : undefined;
    return {
      items: cloneItems(items),
      activeIndices: active,
      pointers,
      meta: { "第": index, "和": sum },
    };
  };

  steps.push({
    id: "sum-ready",
    kind: "ready",
    state: snapshot([], 0, 0),
    activeTargets: [],
    message: "把每个数收进盒子里。",
    codeLine: L_INIT,
  });

  let sum = 0;
  for (let i = 0; i < items.length; i += 1) {
    const id = items[i].id;
    steps.push({
      id: `sum-read-${i}`,
      kind: "compare",
      state: snapshot([i], sum, i + 1, id),
      activeTargets: [id],
      message: `点击 ${items[i].value}，收进盒子。`,
      codeLine: L_READ,
      expectedAction: { type: "select", target: id },
    });
    sum += items[i].value;
    steps.push({
      id: `sum-add-${i}`,
      kind: "pass",
      state: snapshot([i], sum, i + 1, id),
      activeTargets: [id],
      message: `盒子里变成 ${sum}。`,
      codeLine: L_ADD,
    });
  }

  steps.push({
    id: "sum-complete",
    kind: "complete",
    state: snapshot([], sum, items.length),
    activeTargets: [],
    message: `完成！总和是 ${sum}。`,
    codeLine: L_OUTPUT,
  });

  return {
    id: "sum-loop-sequence",
    title: "求和 · 逐个累加",
    renderer: "sequence",
    initialState: snapshot([], 0, 0),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}

export const SUM_LOOP_DEMO_VALUES = [3, 5, 2, 7, 1];
