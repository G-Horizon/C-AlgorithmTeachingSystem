import type { GridCell, GridState, InteractionSpec, InteractionStep } from "../../interactionSpec";

const CODE = [
  "#include <iostream>",
  "#include <queue>",
  "#include <vector>",
  "using namespace std;",
  "",
  "int main() {",
  "    int n, m;",
  "    cin >> n >> m;",
  "    vector<string> grid(n);",
  "    for (string& row : grid) cin >> row;",
  "    if (grid[0][0] == '#') { cout << 0; return 0; }",
  "    vector<vector<int>> vis(n, vector<int>(m, 0));",
  "    queue<pair<int, int>> q;",
  "    q.push({0, 0});",
  "    vis[0][0] = 1;",
  "    int dx[4] = {-1, 1, 0, 0};",
  "    int dy[4] = {0, 0, -1, 1};",
  "    int cnt = 0;",
  "    while (!q.empty()) {",
  "        auto [x, y] = q.front(); q.pop();",
  "        cnt++;",
  "        for (int k = 0; k < 4; k++) {",
  "            int nx = x + dx[k], ny = y + dy[k];",
  "            if (nx < 0 || nx >= n || ny < 0 || ny >= m) continue;",
  "            if (grid[nx][ny] == '#' || vis[nx][ny]) continue;",
  "            vis[nx][ny] = 1;",
  "            q.push({nx, ny});",
  "        }",
  "    }",
  "    cout << cnt;",
  "    return 0;",
  "}",
].join("\n");

// 行号(1-based):10=读网格, 11=起点墙检查, 14=起点入队, 21=cnt++, 23=算邻居, 27=入队, 30=输出计数
const L_READ = 10;
const L_START_WALL = 11;
const L_PUSH_START = 14;
const L_COUNT = 21;
const L_EXPAND = 23;
const L_ENQUEUE = 27;
const L_DONE = 30;

export const GRID_REACHABLE_MAP: readonly string[] = [
  "..#.",
  ".##.",
  "....",
];

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

function cellId(row: number, col: number) {
  return `r${row}c${col}`;
}

export function createBfsGridReachableSpec(
  map: readonly string[] = GRID_REACHABLE_MAP,
): InteractionSpec<GridState> {
  const rows = map.length;
  const cols = map[0]?.length ?? rows;

  const baseCells: GridCell[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const passable = map[r][c] !== "#";
      baseCells.push({
        id: cellId(r, c),
        row: r,
        col: c,
        passable,
        status: passable ? "pending" : undefined,
      });
    }
  }

  const statuses = new Map<string, GridCell["status"]>();
  const values = new Map<string, string>();
  const queue: string[] = [];
  let cnt = 0;

  const snapshot = (
    activeCell: string | undefined,
    direction: string | undefined,
    meta: Record<string, string | number>,
  ): GridState => ({
    cells: baseCells.map((cell) => ({
      ...cell,
      value: values.get(cell.id),
      status: statuses.get(cell.id) ?? cell.status,
    })),
    cols,
    activeCell,
    direction,
    meta,
  });

  const steps: InteractionStep<GridState>[] = [];

  steps.push({
    id: "grid-ready",
    kind: "ready",
    state: snapshot(undefined, undefined, { "起点": "左上" }),
    activeTargets: [],
    message: "先看网格：深色是墙，不能走。",
    codeLine: L_READ,
  });

  const startId = cellId(0, 0);
  steps.push({
    id: "grid-start-check",
    kind: "visit",
    state: snapshot(startId, undefined, { "起点": "空位" }),
    activeTargets: [startId],
    message: "起点是空位，不是墙。",
    codeLine: L_START_WALL,
    expectedAction: { type: "select", target: startId },
  });

  values.set(startId, "0");
  statuses.set(startId, "queued");
  queue.push(startId);
  steps.push({
    id: "grid-start-enqueue",
    kind: "enqueue",
    state: snapshot(undefined, undefined, { "入队": "起点" }),
    activeTargets: [],
    message: "起点入队，准备出发。",
    codeLine: L_PUSH_START,
  });

  let counter = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentCell = baseCells.find((cell) => cell.id === current);
    if (!currentCell) continue;
    cnt += 1;
    values.set(current, String(cnt));
    statuses.set(current, "visited");
    steps.push({
      id: `grid-dequeue-${current}`,
      kind: "dequeue",
      state: snapshot(current, undefined, { "计数": cnt }),
      activeTargets: [],
      message: `取出格子，计数 ${cnt}。`,
      codeLine: L_COUNT,
    });

    for (const [dr, dc] of DIRS) {
      const nr = currentCell.row + dr;
      const nc = currentCell.col + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const neighborId = cellId(nr, nc);
      const neighbor = baseCells.find((cell) => cell.id === neighborId);
      if (!neighbor || !neighbor.passable) continue;
      if (values.has(neighborId)) continue;

      const direction = dr === -1 ? "上" : dr === 1 ? "下" : dc === -1 ? "左" : "右";
      steps.push({
        id: `grid-expand-${counter++}`,
        kind: "expand",
        state: snapshot(neighborId, direction, { "新格": `(${nr},${nc})` }),
        activeTargets: [neighborId],
        message: `向${direction}发现空位。`,
        codeLine: L_EXPAND,
        expectedAction: { type: "select", target: neighborId },
      });
      values.set(neighborId, "0");
      statuses.set(neighborId, "queued");
      queue.push(neighborId);
      steps.push({
        id: `grid-enqueue-${counter++}`,
        kind: "enqueue",
        state: snapshot(neighborId, undefined, { "入队": `(${nr},${nc})` }),
        activeTargets: [],
        message: `(${nr},${nc}) 入队。`,
        codeLine: L_ENQUEUE,
      });
    }
  }

  steps.push({
    id: "grid-complete",
    kind: "complete",
    state: snapshot(undefined, undefined, { "完成": `${cnt} 格可达` }),
    activeTargets: [],
    message: `完成！一共可达 ${cnt} 格。`,
    codeLine: L_DONE,
  });

  return {
    id: "bfs-grid-reachable",
    title: "BFS 网格可达",
    renderer: "grid",
    initialState: snapshot(undefined, undefined, { "起点": "左上" }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
