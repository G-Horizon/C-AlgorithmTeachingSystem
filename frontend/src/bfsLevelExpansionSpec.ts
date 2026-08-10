import type { GraphNode, GraphState, InteractionSpec, InteractionStep } from "./interactionSpec";

const CODE = [
  "    int n, m, start;",
  "    cin >> n >> m >> start;",
  "    vector<vector<int>> graph(n + 1);",
  "    while (m--) {",
  "        int a, b; cin >> a >> b;",
  "        graph[a].push_back(b);",
  "        graph[b].push_back(a);",
  "    }",
  "    vector<int> dist(n + 1, -1);",
  "    queue<int> q;",
  "    dist[start] = 0;",
  "    q.push(start);",
  "    while (!q.empty()) {",
  "        int u = q.front(); q.pop();",
  "        for (int v : graph[u]) if (dist[v] == -1) {",
  "            dist[v] = dist[u] + 1;",
  "            q.push(v);",
  "        }",
  "    }",
  "    for (int i = 1; i <= n; i++) {",
  "        if (i > 1) cout << ' ';",
  "        cout << dist[i];",
  "    }",
].join("\n");

// 行号(1-based,CODE 为无头循环体):9=dist 初始化, 11=dist[start]=0, 12=q.push(start),
// 14=出队, 16=dist[v]=dist[u]+1, 17=q.push(v), 23=完成
const L_INIT = 9;
const L_START_DIST = 11;
const L_START_ENQUEUE = 12;
const L_DEQUEUE = 14;
const L_EXPAND = 16;
const L_ENQUEUE = 17;
const L_DONE = 23;

type NodeSeed = {
  id: string;
  label: string;
  x: number;
  y: number;
};

function cloneNodes(nodes: GraphNode[]): GraphNode[] {
  return nodes.map((node) => ({ ...node, neighbors: [...node.neighbors] }));
}

export function createBfsLevelExpansionSpec(
  seeds: readonly NodeSeed[],
  edges: ReadonlyArray<[string, string]>,
  start: string,
): InteractionSpec<GraphState> {
  const nodes: GraphNode[] = seeds.map((seed) => ({ ...seed, neighbors: [] }));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  for (const [a, b] of edges) {
    nodeById.get(a)?.neighbors.push(b);
    nodeById.get(b)?.neighbors.push(a);
  }

  const steps: InteractionStep<GraphState>[] = [];
  const dist: Record<string, number> = {};
  const queue: string[] = [];

  const snapshot = (activeTargets: string[], meta: Record<string, string | number>) => ({
    nodes: cloneNodes(nodes),
    queue: [...queue],
    meta,
  });
  const applyDist = () => {
    nodes.forEach((node) => {
      node.dist = typeof dist[node.id] === "number" ? dist[node.id] : undefined;
    });
  };

  // 初始 all dist undefined
  applyDist();
  steps.push({
    id: "bfs-ready",
    kind: "ready",
    state: snapshot([], { "准备": "距离 -1" }),
    activeTargets: [],
    message: "先给所有点设好距离 -1。",
    codeLine: L_INIT,
  });

  const startLabel = nodeById.get(start)?.label ?? start;
  steps.push({
    id: "bfs-start-dist",
    kind: "visit",
    state: snapshot([], { "起点": startLabel }),
    activeTargets: [start],
    message: "给起点设置距离 0。",
    codeLine: L_START_DIST,
    expectedAction: { type: "select", target: start },
  });

  dist[start] = 0;
  applyDist();
  queue.push(start);
  applyDist();
  steps.push({
    id: "bfs-start-enqueue",
    kind: "enqueue",
    state: snapshot([], { "入队": startLabel }),
    activeTargets: [],
    message: "起点入队，先处理它。",
    codeLine: L_START_ENQUEUE,
  });

  let stepCounter = 0;
  while (queue.length > 0) {
    const current = queue[0];
    const currentLabel = nodeById.get(current)?.label ?? current;
    queue.shift();
    applyDist();
    steps.push({
      id: `bfs-dequeue-${current}`,
      kind: "dequeue",
      state: snapshot([], { "出队": currentLabel, "层": dist[current] ?? "?" }),
      activeTargets: [],
      message: `弹出队首 ${currentLabel}，扩散它的邻居。`,
      codeLine: L_DEQUEUE,
    });

    for (const neighbor of nodeById.get(current)?.neighbors ?? []) {
      if (typeof dist[neighbor] === "number") continue;
      const label = nodeById.get(neighbor)?.label ?? neighbor;
      steps.push({
        id: `bfs-expand-${stepCounter++}`,
        kind: "expand",
        state: snapshot([], { "层": (dist[current] ?? 0) + 1 }),
        activeTargets: [neighbor],
        message: `访问邻居 ${label}：距离加 1。`,
        codeLine: L_EXPAND,
        expectedAction: { type: "select", target: neighbor },
      });
      dist[neighbor] = (dist[current] ?? 0) + 1;
      applyDist();
      queue.push(neighbor);
      applyDist();
      steps.push({
        id: `bfs-enqueue-${stepCounter++}`,
        kind: "enqueue",
        state: snapshot([], { "入队": label, "层": dist[neighbor] }),
        activeTargets: [],
        message: `${label} 距离 ${dist[neighbor]}，入队。`,
        codeLine: L_ENQUEUE,
      });
    }
  }

  applyDist();
  steps.push({
    id: "bfs-complete",
    kind: "complete",
    state: snapshot([], { "完成": "全部访问" }),
    activeTargets: [],
    message: "完成！所有可达点都已访问。",
    codeLine: L_DONE,
  });

  return {
    id: "bfs-level-expansion-sequence",
    title: "BFS 层序扩散 · 图交互模板",
    renderer: "graph",
    initialState: snapshot([], { "准备": "距离 -1" }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}

export const BFS_LEVEL_EXPANSION_NODES: readonly NodeSeed[] = [
  { id: "1", label: "1", x: 50, y: 18 },
  { id: "2", label: "2", x: 24, y: 55 },
  { id: "3", label: "3", x: 76, y: 55 },
  { id: "4", label: "4", x: 16, y: 88 },
  { id: "5", label: "5", x: 84, y: 88 },
];

export const BFS_LEVEL_EXPANSION_EDGES: ReadonlyArray<[string, string]> = [
  ["1", "2"],
  ["1", "3"],
  ["2", "4"],
  ["3", "5"],
];

export const BFS_LEVEL_EXPANSION_START = "1";
