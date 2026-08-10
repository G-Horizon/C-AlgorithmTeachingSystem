import type { InteractionSpec, InteractionStep, TableCell, TableState } from "./interactionSpec";

const CODE = [
  "#include <iostream>",
  "#include <vector>",
  "using namespace std;",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "",
  "    // f[i] 表示走到第 i 阶的方法数",
  "    vector<long long> f(n + 2, 0);",
  "    f[0] = 1;",
  "    f[1] = 1;",
  "",
  "    // 最后一步来自 i - 1 或 i - 2",
  "    for (int i = 2; i <= n; i++) {",
  "        f[i] = f[i - 1] + f[i - 2];",
  "    }",
  "",
  "    cout << f[n];",
  "    return 0;",
  "}",
].join("\n");

// 行号(1-based):10=数组准备, 11=f[0]=1, 12=f[1]=1, 16=f[i]=..., 19=cout
const L_PREP = 10;
const L_F0 = 11;
const L_F1 = 12;
const L_FILL = 16;
const L_ANSWER = 19;
const L_DONE = 20;

function buildCells(n: number): TableCell[][] {
  const cells: TableCell[] = [];
  for (let i = 0; i <= n; i += 1) {
    cells.push({ id: `f${i}`, row: 0, col: i, label: `f[${i}]`, status: "pending" });
  }
  return [cells];
}

export function createClimbStairsSpec(n: number): InteractionSpec<TableState> {
  const values = new Array<number | undefined>(n + 1).fill(undefined);
  const steps: InteractionStep<TableState>[] = [];

  const snapshot = (activeCell: string | undefined, sources: string[]): TableState => {
    const grid = buildCells(n);
    const row = grid[0];
    for (let i = 0; i <= n; i += 1) {
      const value = values[i];
      if (typeof value === "number") {
        row[i].value = String(value);
      }
      if (i === n && typeof value === "number") {
        row[i].status = "answer";
      } else if (typeof value === "number") {
        row[i].status = "computed";
      }
    }
    if (activeCell) {
      const cell = row.find((c) => c.id === activeCell);
      if (cell && typeof values[cell.col] !== "number") {
        cell.status = "active";
      }
    }
    for (const source of sources) {
      const cell = row.find((c) => c.id === source);
      if (cell) cell.status = "source";
    }
    return {
      grid,
      rowHeaders: ["f"],
      colHeaders: Array.from({ length: n + 1 }, (_, i) => `f[${i}]`),
      activeCell,
      sources,
      meta: { "答案": typeof values[n] === "number" ? values[n] : "?" },
    };
  };

  const pushFillStep = (id: string, i: number) => {
    steps.push({
      id,
      kind: "fill",
      state: snapshot(`f${i}`, [`f${i - 1}`, `f${i - 2}`]),
      activeTargets: [`f${i}`],
      message: `算 f[${i}] = f[${i - 1}] + f[${i - 2}]。`,
      codeLine: L_FILL,
      expectedAction: { type: "select", target: `f${i}` },
    });
    values[i] = values[i - 1]! + values[i - 2]!;
  };

  steps.push({
    id: "stairs-ready",
    kind: "ready",
    state: snapshot(undefined, []),
    activeTargets: [],
    message: "先准备好数组 f。",
    codeLine: L_PREP,
  });

  values[0] = 1;
  steps.push({
    id: "stairs-f0",
    kind: "init",
    state: snapshot("f0", []),
    activeTargets: ["f0"],
    message: "填 f[0] = 1。",
    codeLine: L_F0,
    expectedAction: { type: "select", target: "f0" },
  });

  values[1] = 1;
  steps.push({
    id: "stairs-f1",
    kind: "init",
    state: snapshot("f1", []),
    activeTargets: ["f1"],
    message: "填 f[1] = 1。",
    codeLine: L_F1,
    expectedAction: { type: "select", target: "f1" },
  });

  for (let i = 2; i <= n; i += 1) {
    pushFillStep(`stairs-fill-${i}`, i);
  }

  steps.push({
    id: "stairs-answer",
    kind: "answer",
    state: snapshot(`f${n}`, n >= 2 ? [`f${n - 1}`, `f${n - 2}`] : []),
    activeTargets: [`f${n}`],
    message: `答案 f[${n}] = ${values[n]}。`,
    codeLine: L_ANSWER,
    expectedAction: { type: "select", target: `f${n}` },
  });

  steps.push({
    id: "stairs-complete",
    kind: "complete",
    state: snapshot(undefined, []),
    activeTargets: [],
    message: "完成！表格填满，答案出来了。",
    codeLine: L_DONE,
  });

  return {
    id: "climb-stairs-table",
    title: "一维递推：爬楼梯 · 表格交互模板",
    renderer: "table",
    initialState: snapshot(undefined, []),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}

export const CLIMB_STAIRS_N = 6;
