import type { InteractionSpec, InteractionStep, IntervalItem, IntervalState } from "./interactionSpec";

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
  "    int count = 0, lastEnd = -1;",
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
const L_SELECT = 19;
const L_DONE = 23;

export const ACTIVITY_INTERVALS: ReadonlyArray<[number, number]> = [
  [1, 3],
  [2, 5],
  [3, 6],
  [5, 7],
  [6, 9],
];

export function createActivitySelectionSpec(
  raw: ReadonlyArray<[number, number]> = ACTIVITY_INTERVALS,
): InteractionSpec<IntervalState> {
  // 按结束时间排序(贪心第一步)
  const sorted = raw
    .map(([start, end], index) => ({ id: `act-${index}`, label: `A${index + 1}`, start, end }))
    .sort((a, b) => a.end - b.end);
  const maxTime = Math.max(...sorted.map((item) => item.end));

  const statuses = new Map<string, IntervalItem["status"]>();
  let lastEnd = -1;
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
    id: "act-ready",
    kind: "ready",
    state: snapshot(undefined, { "区间": sorted.length }),
    activeTargets: [],
    message: "先按结束时间从小到大排好。",
    codeLine: L_SORT,
  });

  // 每个区间:决策步(用户选/跳过)+ 结果步(自动)
  sorted.forEach((item, index) => {
    const shouldSelect = item.start >= lastEnd;
    const decisionId = shouldSelect ? item.id : `skip-${item.id}`;
    steps.push({
      id: `act-decide-${index}`,
      kind: "decide",
      state: snapshot(item.id, { "决策": `${index + 1}/${sorted.length}`, "已选": selectedCount }),
      activeTargets: [item.id],
      message: shouldSelect
        ? `看 ${item.label}（${item.start}-${item.end}）：能接上，选它。`
        : `看 ${item.label}（${item.start}-${item.end}）：和前一个冲突，跳过。`,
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
      id: `act-result-${index}`,
      kind: "result",
      state: snapshot(item.id, { "已选": selectedCount }),
      activeTargets: [],
      message: shouldSelect
        ? `选上 ${item.label}，现在从 ${item.end} 继续。`
        : `${item.label} 冲突，跳过它。`,
      codeLine: shouldSelect ? L_SELECT : L_LOOP,
    });
  });

  steps.push({
    id: "act-complete",
    kind: "complete",
    state: snapshot(undefined, { "共选": selectedCount }),
    activeTargets: [],
    message: `完成！一共选了 ${selectedCount} 个活动。`,
    codeLine: L_DONE,
  });

  return {
    id: "activity-selection",
    title: "活动选择 · 区间交互模板",
    renderer: "interval",
    initialState: snapshot(undefined, { "区间": sorted.length }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
