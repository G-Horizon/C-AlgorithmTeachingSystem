import type { GridCell, GridState, InteractionSpec, InteractionStep } from "../interactionSpec";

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
  "    for (int i = 0; i < n; i++) cin >> grid[i];",
  "    if (grid[0][0] == '#') { cout << 0 << endl; return 0; }",
  "    vector<vector<bool>> vis(n, vector<bool>(m, false));",
  "    queue<pair<int, int>> q;",
  "    q.push({0, 0});",
  "    vis[0][0] = true;",
  "    int count = 0;",
  "    int dx[4] = {-1, 1, 0, 0};",
  "    int dy[4] = {0, 0, -1, 1};",
  "    while (!q.empty()) {",
  "        auto [x, y] = q.front(); q.pop();",
  "        count++;",
  "        for (int k = 0; k < 4; k++) {",
  "            int nx = x + dx[k], ny = y + dy[k];",
  "            if (nx < 0 || nx >= n || ny < 0 || ny >= m) continue;",
  "            if (grid[nx][ny] == '#' || vis[nx][ny]) continue;",
  "            vis[nx][ny] = true;",
  "            q.push({nx, ny});",
  "        }",
  "    }",
  "    cout << count << endl;",
  "    return 0;",
  "}",
].join("\n");

const L_PREP = 12;
const L_START_PUSH = 14;
const L_START_VIS = 15;
const L_DEQUEUE = 20;
const L_CHECK = 25;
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

const DIR_NAMES: Record<string, string> = {
  "-1,0": "上",
  "1,0": "下",
  "0,-1": "左",
  "0,1": "右",
};

function cellId(row: number, col: number) {
  return `r${row}c${col}`;
}

export function createBfsGridReachableSpec(
  map: readonly string[] = GRID_REACHABLE_MAP,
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
  const valueMap = new Map<string, string>();

  const snapshot = (
    active: string | undefined,
    direction: string | undefined,
    meta: Record<string, string | number>,
  ): GridState => ({
    cells: cells.map((cell) => ({
      ...cell,
      status: statuses.get(cell.id) ?? cell.status,
      value: valueMap.get(cell.id),
    })),
    cols,
    activeCell: active,
    direction,
    meta,
  });

  const steps: InteractionStep<GridState>[] = [];

  steps.push({
    id: "reachable-ready",
    kind: "ready",
    state: snapshot(undefined, undefined, { "起点": "左上" }),
    activeTargets: [],
    message: "深色是墙，只走 . 格子。",
    codeLine: L_PREP,
  });

  const startId = cellId(0, 0);
  if (map[0][0] === "#") {
    steps.push({
      id: "reachable-start-wall",
      kind: "visit",
      state: snapshot(startId, undefined, { "起点": "墙" }),
      activeTargets: [startId],
      message: "起点是墙，直接输出 0。",
      codeLine: L_DONE,
      expectedAction: { type: "select", target: startId },
    });
    steps.push({
      id: "reachable-wall-complete",
      kind: "complete",
      state: snapshot(undefined, undefined, { "可达": 0 }),
      activeTargets: [],
      message: "完成！可达格子 0 个。",
      codeLine: L_DONE,
    });
  } else {
    statuses.set(startId, "source");
    steps.push({
      id: "reachable-start",
      kind: "visit",
      state: snapshot(startId, undefined, { "起点": "0" }),
      activeTargets: [startId],
      message: "起点可走，先标记它。",
      codeLine: L_START_VIS,
      expectedAction: { type: "select", target: startId },
    });
    statuses.set(startId, "queued");
    steps.push({
      id: "reachable-start-enqueue",
      kind: "enqueue",
      state: snapshot(undefined, undefined, { "起点": "入队" }),
      activeTargets: [],
      message: "起点入队，准备出发。",
      codeLine: L_START_PUSH,
    });

    const queue: string[] = [startId];
    let count = 0;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const cell = cells.find((item) => item.id === cur)!;
      statuses.set(cur, "visited");
      count += 1;
      valueMap.set(cur, String(count));
      steps.push({
        id: `reachable-dequeue-${cur}`,
        kind: "dequeue",
        state: snapshot(cur, undefined, { "可达": count, "当前": `(${cell.row},${cell.col})` }),
        activeTargets: [],
        message: `弹出(${cell.row},${cell.col})，可达${count}。`,
        codeLine: L_DEQUEUE,
      });

      for (const [dr, dc] of DIRS) {
        const nr = cell.row + dr;
        const nc = cell.col + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nid = cellId(nr, nc);
        const neighbor = cells.find((item) => item.id === nid)!;
        if (!neighbor.passable) continue;
        if (statuses.has(nid)) continue;

        const dir = DIR_NAMES[`${dr},${dc}`];
        steps.push({
          id: `reachable-expand-${nid}`,
          kind: "expand",
          state: snapshot(nid, dir, { "可达": count, "方向": dir }),
          activeTargets: [nid],
          message: `向${dir}发现(${nr},${nc})，能走。`,
          codeLine: L_CHECK,
          expectedAction: { type: "select", target: nid },
        });
        statuses.set(nid, "queued");
        queue.push(nid);
        steps.push({
          id: `reachable-enqueue-${nid}`,
          kind: "enqueue",
          state: snapshot(nid, undefined, { "入队": `(${nr},${nc})`, "可达": count }),
          activeTargets: [],
          message: `(${nr},${nc}) 入队。`,
          codeLine: L_ENQUEUE,
        });
      }
    }

    steps.push({
      id: "reachable-complete",
      kind: "complete",
      state: snapshot(undefined, undefined, { "可达": count }),
      activeTargets: [],
      message: `完成！可达格子共 ${count} 个。`,
      codeLine: L_DONE,
    });
  }

  return {
    id: "bfs-grid-reachable",
    title: "BFS·网格可达",
    renderer: "grid",
    initialState: snapshot(undefined, undefined, { "起点": "左上" }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}
