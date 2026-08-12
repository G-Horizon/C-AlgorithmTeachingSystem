import type { InteractionSpec, InteractionStep, RecursionNode, RecursionState } from "./interactionSpec";

const CODE = [
  "#include <iostream>",
  "using namespace std;",
  "",
  "long long recursiveSum(int n) {",
  "    if (n == 1) return 1;",
  "    long long child = recursiveSum(n - 1);",
  "    return n + child;",
  "}",
  "",
  "int main() {",
  "    int n;",
  "    cin >> n;",
  "    cout << recursiveSum(n);",
  "    return 0;",
  "}",
].join("\n");

// 行号(1-based):13=main 调用, 6=递归调用, 5=出口返回 1, 7=返回 n+child
const L_CALL_MAIN = 13;
const L_RECURSE = 6;
const L_BASE = 5;
const L_RETURN = 7;

const NODE_IDS = ["sum4", "sum3", "sum2", "sum1"];

function cloneNodes(nodes: RecursionNode[]): RecursionNode[] {
  return nodes.map((node) => ({ ...node }));
}

export function createRecursionSumSpec(n: number): InteractionSpec<RecursionState> {
  const nodes: RecursionNode[] = [];
  for (let i = n; i >= 1; i -= 1) {
    const depth = n - i;
    nodes.push({
      id: `sum${i}`,
      label: `sum(${i})`,
      parent: i < n ? `sum${i + 1}` : undefined,
      depth,
      status: "pending",
    });
  }

  const statuses: Record<string, RecursionNode["status"]> = {};
  const stack: string[] = [];
  const returns: Record<string, string> = {};

  const snapshot = (activeTargets: string[], meta: Record<string, string | number>): RecursionState => ({
    tree: cloneNodes(nodes).map((node) => ({ ...node, status: statuses[node.id] ?? "pending" })),
    stack: [...stack],
    returnValues: { ...returns },
    activePath: [...stack],
    meta,
  });

  const setStatus = (id: string, status: RecursionNode["status"]) => {
    statuses[id] = status;
  };

  const steps: InteractionStep<RecursionState>[] = [];

  steps.push({
    id: "recursion-ready",
    kind: "ready",
    state: snapshot([], { "调用": "sum(4)", "栈": 0 }),
    activeTargets: [],
    message: "准备调用 sum(4)。",
    codeLine: L_CALL_MAIN,
  });

  // 压栈阶段(用户点选当前调用的帧)
  for (let i = n; i >= 1; i -= 1) {
    const id = `sum${i}`;
    const isRoot = i === n;
    if (!isRoot) {
      setStatus(`sum${i + 1}`, "expanded");
    }
    setStatus(id, "active");
    stack.push(id);
    steps.push({
      id: `recursion-call-${i}`,
      kind: "call",
      state: snapshot([id], { "调用": `sum(${i})`, "栈": stack.length }),
      activeTargets: [id],
      message: `调用 sum(${i})，压入栈帧。`,
      codeLine: isRoot ? L_CALL_MAIN : L_RECURSE,
      expectedAction: { type: "select", target: id },
    });
  }

  // 返回阶段(自动,结果沿链回传)
  for (let i = 1; i <= n; i += 1) {
    const id = `sum${i}`;
    const childValue = i === 1 ? 1 : Number(returns[`sum${i - 1}`]);
    const value = i === 1 ? 1 : i + childValue;
    returns[id] = String(value);
    setStatus(id, "done");
    stack.pop();
    steps.push({
      id: `recursion-return-${i}`,
      kind: "return",
      state: snapshot([], { "返回": `sum(${i})=${value}`, "栈": stack.length }),
      activeTargets: [],
      message: i === 1 ? "sum(1) 命中出口，返回 1。" : `sum(${i})=${i}+${childValue}=${value}，返回。`,
      codeLine: i === 1 ? L_BASE : L_RETURN,
    });
  }

  steps.push({
    id: "recursion-complete",
    kind: "complete",
    state: snapshot([], { "答案": returns[`sum${n}`] ?? "?" }),
    activeTargets: [],
    message: "完成！调用栈清空，答案出来了。",
    codeLine: L_CALL_MAIN,
  });

  return {
    id: "recursion-sum-call-stack",
    title: "调用栈压入与弹出 · 递归交互模板",
    renderer: "recursion",
    initialState: snapshot([], { "调用": "sum(4)", "栈": 0 }),
    code: CODE,
    steps,
    controls: { previous: true, next: true, autoplay: true, reset: true },
  };
}

export const RECURSION_SUM_N = 4;
export const RECURSION_SUM_NODE_IDS = NODE_IDS;
