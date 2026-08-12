import type { InteractionSpec, InteractionStep, IntervalItem, IntervalState } from "../interactionSpec";

const CODE = [
  "#include <iostream>",
  "#include <algorithm>",
  "#include <vector>",
  "using namespace std;",
  "",
  "struct Act { int start, end; };",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    vector<Act> acts(n);",
  "    for (int i = 0; i < n; i++) cin >> acts[i].start >> acts[i].end;",
  "    sort(acts.begin(), acts.end(), [](const Act& a, const Act& b) {",
  "        return a.end < b.end;",
  "    });",
  "    int count = 0, lastEnd = -2000000000;",
  "    for (const Act& act : acts) {",
  "        if (act.start >= lastEnd) {",
  "            count++;",
  "            lastEnd = act.end;",
  "        }",
  "    }",
  "    cout << count;",
  "    return 0;",
  "}",
].join("\n");

const L_SORT = 13;
const L_LOOP = 17;
const L_IF = 18;
const L_COUNT = 19;
const L_DONE = 23;

export const GREEDY_ACTIVITY_MAX_DEMO: ReadonlyArray<[number, number]> = [
  [1, 3],
  [2, 5],
  [4, 6],
  [6, 7],
  [5, 8],
];

export function createGreedyActivityMaxCountSpec(
  raw: ReadonlyArray<[number, number]> = GREEDY_ACTIVITY_MAX_DEMO,
): InteractionSpec<IntervalState> {
  const sorted = raw
    .map(([start, end], index) => ({ id: `gam-${index}`, label: `A${index + 1}`, start, end }))
    .sort((a, b) => a.end - b.end);
  const maxTime = Math.max(...sorted.map((item) => item.end));

  const statuses = new Map<string, IntervalItem["status"]>();
  let lastEnd = sorted[0].start - 1;
  let selectedCount = 0;

  const snapshot = (activeId: string | undefined, meta: Record<string, string | number>): IntervalState => ({
    intervals: sorted.map((item) => ({ ...item, status: statuses.get(item.id) ?? "pending" })),
    maxTime,
    pointer: activeId,
    selected: sorted.filter((item) => statuses.get(item.id) === "selected").map((item) => item.id),
    meta,
  });

  const steps: InteractionStep<IntervalState>[] = [];

  steps.push({
    id: "gam-ready",
    kind: "ready",
    state: snapshot(undefined, { "区间": sorted.length }),
    activeTargets: [],
    message: "按结束排好，结束=开始不冲突。",
    codeLine: L_SORT,
  });

  sorted.forEach((item, index) => {
    const shouldSelect = item.start >= lastEnd;
    const decisionId = shouldSelect ? item.id : `skip-${item.id}`;
    steps.push({
      id: `gam-decide-${index}`,
      kind: "decide",
      state: snapshot(item.id, { "决策": `${index + 1}/${sorted.length}`, "已选": selectedCount }),
      activeTargets: [item.id],
      message: shouldSelect ? `能接上，选 ${item.label}。` : `和前面冲突，跳过 ${item.label}。`,
      codeLine: L_IF,
      expectedAction: { type: "select", target: decisionId },
    });

    if (shouldSelect) {
      statuses.set(item.id, "selected");
      lastEnd = item.end;
      selectedCount += 1;
    } else {
      statuses.set(item.id, "rejected");
    }
    steps.push({
      id: `gam-result-${index}`,
      kind: "result",
      state: snapshot(item.id, { "已选": selectedCount }),
      activeTargets: [],
      message: shouldSelect
        ? `已选 ${item.label}，从 ${item.end} 继续。`
        : `跳过 ${item.label}，看下一个。`,
      codeLine: shouldSelect ? L_COUNT : L_LOOP,
    });
  });

  steps.push({
    id: "gam-complete",
    kind: "complete",
    state: snapshot(undefined, { "共选": selectedCount }),
    activeTargets: [],
    message: `完成！最多能参加 ${selectedCount} 个。`,
    codeLine: L_DONE,
  });

  return {
    id: "greedy-activity-max-count",
    title: "贪心·活动选择 · 最多活动数",
    renderer: "interval",
    initialState: snapshot(undefined, { "区间": sorted.length }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
