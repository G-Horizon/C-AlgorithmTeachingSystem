import type { GridCell, GridState, InteractionSpec, InteractionStep } from "./interactionSpec";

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
  "    vector<vector<int>> dist(n, vector<int>(m, -1));",
  "    queue<pair<int, int>> q;",
  "    if (grid[0][0] == '.') { dist[0][0] = 0; q.push({0, 0}); }",
  "    int dx[4] = {-1, 1, 0, 0};",
  "    int dy[4] = {0, 0, -1, 1};",
  "    while (!q.empty()) {",
  "        auto [x, y] = q.front(); q.pop();",
  "        for (int k = 0; k < 4; k++) {",
  "            int nx = x + dx[k], ny = y + dy[k];",
  "            if (nx < 0 || nx >= n || ny < 0 || ny >= m) continue;",
  "            if (grid[nx][ny] == '#' || dist[nx][ny] != -1) continue;",
  "            dist[nx][ny] = dist[x][y] + 1;",
  "            q.push({nx, ny});",
  "        }",
  "    }",
  "    for (int i = 0; i < n; i++) {",
  "        for (int j = 0; j < m; j++) cout << dist[i][j] << ' ';",
  "        cout << '\\n';",
  "    }",
  "    return 0;",
  "}",
].join("\n");

const L_PREP = 11;
const L_START = 13;
const L_DEQUEUE = 17;
const L_EXPAND = 22;
const L_ENQUEUE = 23;
const L_DONE = 26;

export const GRID_MAP: readonly string[] = [
  "....",
  "....",
  "#...",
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

export function createGridBfsSpec(
  map: readonly string[] = GRID_MAP,
  start = [0, 0] as const,
): InteractionSpec<GridState> {
  const rows = map.length;
  const cols = map[0]?.length ?? rows;

  const cells: GridCell[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const passable = map[r][c] !== "#";
      cells.push({
        id: cellId(r, c),
        row: r,
        col: c,
        passable,
        status: passable ? "pending" : undefined,
      });
    }
  }

  const statuses = new Map<string, GridCell["status"]>();
  const distMap = new Map<string, number>();
  const queue: string[] = [];

  const snapshot = (activeCell: string | undefined, direction: string | undefined, meta: Record<string, string | number>): GridState => ({
    cells: cells.map((cell) => ({
      ...cell,
      value: distMap.has(cell.id) ? String(distMap.get(cell.id)) : undefined,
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
    codeLine: L_PREP,
  });

  // 起点
  const [sr, sc] = start;
  const startId = cellId(sr, sc);
  steps.push({
    id: "grid-start",
    kind: "visit",
    state: snapshot(startId, undefined, { "起点": "0" }),
    activeTargets: [startId],
    message: "给起点设置距离 0。",
    codeLine: L_START,
    expectedAction: { type: "select", target: startId },
  });
  distMap.set(startId, 0);
  statuses.set(startId, "source");
  queue.push(startId);
  statuses.set(startId, "queued");
  steps.push({
    id: "grid-start-enqueue",
    kind: "enqueue",
    state: snapshot(undefined, undefined, { "入队": "起点" }),
    activeTargets: [],
    message: "起点入队，先处理它。",
    codeLine: L_START,
  });

  let counter = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentCell = cells.find((cell) => cell.id === current);
    if (!currentCell) continue;
    statuses.set(current, "visited");
    const currentDist = distMap.get(current) ?? 0;
    steps.push({
      id: `grid-dequeue-${current}`,
      kind: "dequeue",
      state: snapshot(current, undefined, { "出队": `(${currentCell.row},${currentCell.col})`, "距离": currentDist }),
      activeTargets: [],
      message: `弹出 (${currentCell.row},${currentCell.col})，距离 ${currentDist}。`,
      codeLine: L_DEQUEUE,
    });

    for (const [dr, dc] of DIRS) {
      const nr = currentCell.row + dr;
      const nc = currentCell.col + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const neighborId = cellId(nr, nc);
      const neighbor = cells.find((cell) => cell.id === neighborId);
      if (!neighbor || !neighbor.passable) continue;
      if (distMap.has(neighborId)) continue;

      const direction = dr === -1 ? "上" : dr === 1 ? "下" : dc === -1 ? "左" : "右";
      steps.push({
        id: `grid-expand-${counter++}`,
        kind: "expand",
        state: snapshot(neighborId, direction, { "新格": `(${nr},${nc})`, "距离": currentDist + 1 }),
        activeTargets: [neighborId],
        message: `向${direction}访问 (${nr},${nc})，距离 ${currentDist + 1}。`,
        codeLine: L_EXPAND,
        expectedAction: { type: "select", target: neighborId },
      });
      distMap.set(neighborId, currentDist + 1);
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
    state: snapshot(undefined, undefined, { "完成": "全部可达" }),
    activeTargets: [],
    message: "完成！所有可走格子都填上了距离。",
    codeLine: L_DONE,
  });

  return {
    id: "grid-bfs-sequence",
    title: "网格 BFS · 网格交互模板",
    renderer: "grid",
    initialState: snapshot(undefined, undefined, { "起点": "左上" }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
