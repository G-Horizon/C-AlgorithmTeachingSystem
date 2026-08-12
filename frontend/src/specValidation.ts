import {
  INTERACTION_RENDERERS,
  type GraphState,
  type GridState,
  type InteractionRenderer,
  type InteractionSpec,
  type IntervalState,
  type NumberArrayState,
  type RecursionState,
  type SequenceState,
  type TableState,
} from "./interactionSpec";

export const RENDERER_KINDS: Record<InteractionRenderer, readonly string[]> = {
  sequence: ["ready", "compare", "swap", "pass", "complete"],
  graph: ["ready", "visit", "enqueue", "dequeue", "expand", "complete"],
  table: ["ready", "init", "fill", "answer", "complete"],
  recursion: ["ready", "call", "return", "complete"],
  grid: ["ready", "visit", "enqueue", "dequeue", "expand", "complete"],
  numberArray: ["ready", "sum", "write", "complete"],
  interval: ["ready", "decide", "result", "complete"],
};

export type ValidationSeverity = "error" | "warn";

export type ValidationIssue = {
  severity: ValidationSeverity;
  rule: number;
  message: string;
  stepId?: string;
};

export type ValidationResult = {
  ok: boolean;
  issues: ValidationIssue[];
  stepCount: number;
};

function charCount(text: string) {
  return Array.from(text).length;
}

/** 文案里的抽象术语（提示 Skill 改成动作化语言），命中只给 warn。 */
const ABSTRACT_TERMS = [
  "交换相邻",
  "遍历",
  "递归调用",
  "状态转移",
  "初始化",
  "比较相邻",
  "复杂度",
  "下标",
  "元素",
];

function stateShapeFor(renderer: InteractionRenderer, state: unknown): boolean {
  const s = state as Record<string, unknown>;
  if (!s || typeof s !== "object") return false;
  switch (renderer) {
    case "sequence": {
      const items = (s.items as SequenceState["items"] | undefined) ?? [];
      return items.length > 0 && items.every((item) => item && typeof item.id === "string" && typeof item.value === "number");
    }
    case "graph": {
      const nodes = (s.nodes as GraphState["nodes"] | undefined) ?? [];
      const queue = s.queue;
      return nodes.length > 0 && Array.isArray(nodes) && nodes.every((n) => n && typeof n.id === "string" && Array.isArray(n.neighbors)) && Array.isArray(queue);
    }
    case "table": {
      const grid = (s.grid as TableState["grid"] | undefined) ?? [];
      return Array.isArray(grid) && grid.length > 0 && grid.every((row) => Array.isArray(row) && row.length > 0 && row.every((cell) => cell && typeof cell.id === "string" && typeof cell.row === "number" && typeof cell.col === "number"));
    }
    case "recursion": {
      const tree = (s.tree as RecursionState["tree"] | undefined) ?? [];
      const stack = s.stack;
      return tree.length > 0 && tree.every((n) => n && typeof n.id === "string" && typeof n.depth === "number") && Array.isArray(stack);
    }
    case "grid": {
      const cells = (s.cells as GridState["cells"] | undefined) ?? [];
      return cells.length > 0 && typeof s.cols === "number" && cells.every((c) => c && typeof c.id === "string" && typeof c.row === "number" && typeof c.col === "number");
    }
    case "numberArray": {
      const rows = (s.rows as NumberArrayState["rows"] | undefined) ?? [];
      return Array.isArray(rows) && rows.length > 0 && rows.every((row) => Array.isArray(row) && row.length > 0 && row.every((d) => d && typeof d.id === "string" && typeof d.place === "number"));
    }
    case "interval": {
      const intervals = (s.intervals as IntervalState["intervals"] | undefined) ?? [];
      return Array.isArray(intervals) && intervals.length > 0 && typeof s.maxTime === "number" && intervals.every((it) => it && typeof it.id === "string" && typeof it.start === "number" && typeof it.end === "number");
    }
    default:
      return false;
  }
}

function targetPoolFor(renderer: InteractionRenderer, state: unknown): string[] {
  const s = state as Record<string, unknown>;
  switch (renderer) {
    case "sequence":
      return ((s.items as SequenceState["items"]) ?? []).map((item) => item.id);
    case "graph":
      return ((s.nodes as GraphState["nodes"]) ?? []).map((node) => node.id);
    case "table":
      return ((s.grid as TableState["grid"]) ?? []).flat().map((cell) => cell.id);
    case "recursion":
      return ((s.tree as RecursionState["tree"]) ?? []).map((node) => node.id);
    case "grid":
      return ((s.cells as GridState["cells"]) ?? []).map((cell) => cell.id);
    case "numberArray":
      return ((s.rows as NumberArrayState["rows"]) ?? []).flat().map((digit) => digit.id);
    case "interval":
      return ((s.intervals as IntervalState["intervals"]) ?? []).map((interval) => interval.id);
    default:
      return [];
  }
}

function isRenderableRenderer(renderer: unknown): renderer is InteractionRenderer {
  return typeof renderer === "string" && (INTERACTION_RENDERERS as readonly string[]).includes(renderer);
}

export function validateSpec(spec: InteractionSpec): ValidationResult {
  const issues: ValidationIssue[] = [];
  const push = (severity: ValidationSeverity, rule: number, message: string, stepId?: string) => {
    issues.push({ severity, rule, message, stepId });
  };

  // 规则 1：必填字段
  const requiredFields: Array<[keyof InteractionSpec, string]> = [
    ["id", "id"],
    ["title", "title"],
    ["renderer", "renderer"],
    ["initialState", "initialState"],
    ["code", "code"],
    ["steps", "steps"],
    ["controls", "controls"],
  ];
  for (const [key, label] of requiredFields) {
    if (spec[key] === undefined || spec[key] === null || spec[key] === "") {
      push("error", 1, `缺少必填字段 ${label}。`);
    }
  }
  if (spec.code === undefined) return { ok: issues.length === 0, issues, stepCount: 0 };

  // 规则 2：renderer 合法
  const renderer = spec.renderer;
  if (!isRenderableRenderer(renderer)) {
    push("error", 2, `renderer "${String(renderer)}" 不在合法集合 ${INTERACTION_RENDERERS.join("/")} 内。`);
    return { ok: issues.length === 0, issues, stepCount: Array.isArray(spec.steps) ? spec.steps.length : 0 };
  }

  const steps = Array.isArray(spec.steps) ? spec.steps : [];
  const stepCount = steps.length;

  // 规则 3：首步 ready / 末步 complete
  if (stepCount === 0) {
    push("error", 3, "steps 为空，至少需要 ready 与 complete 两步。");
  } else {
    if (steps[0].kind !== "ready") push("error", 3, `首步 kind 应为 "ready"，实际为 "${steps[0].kind}"。`, steps[0].id);
    if (steps[stepCount - 1].kind !== "complete") push("error", 3, `末步 kind 应为 "complete"，实际为 "${steps[stepCount - 1].kind}"。`, steps[stepCount - 1].id);
  }

  // 规则 4：codeLine 在代码行数范围内
  const codeLineCount = Array.from(spec.code.split("\n")).length;
  for (const step of steps) {
    if (!Number.isInteger(step.codeLine) || step.codeLine < 1 || step.codeLine > codeLineCount) {
      push("error", 4, `codeLine ${String(step.codeLine)} 越界（代码共 ${codeLineCount} 行，范围 1-${codeLineCount}）。`, step.id);
    }
  }

  const kinds = RENDERER_KINDS[renderer];
  let hasInteractiveStep = false;

  // 规则 7：initialState 形状匹配渲染器
  if (spec.initialState !== undefined && !stateShapeFor(renderer, spec.initialState)) {
    push("error", 7, `initialState 形状不符合 ${renderer} 要求（见 renderer-selection.md 状态形状表）。`);
  }

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];

    // 规则 5：message 非空且 ≤20 字
    if (typeof step.message !== "string" || step.message.trim() === "") {
      push("error", 5, "message 为空。", step.id);
    } else {
      const count = charCount(step.message.trim());
      if (count > 20) {
        push("error", 5, `message 共 ${count} 字，超过 20 字上限。`, step.id);
      }
      for (const term of ABSTRACT_TERMS) {
        if (step.message.includes(term)) {
          push("warn", 10, `文案含抽象术语"${term}"，建议改成动作化语言。`, step.id);
          break;
        }
      }
    }

    // 规则 6：kind 合法
    if (!kinds.includes(step.kind)) {
      push("error", 6, `kind "${step.kind}" 不属于 ${renderer} 的合法集合 ${kinds.join("/")}。`, step.id);
    }

    // 规则 7：状态形状匹配渲染器
    if (step.state !== undefined && !stateShapeFor(renderer, step.state)) {
      push("error", 7, `step.state 形状不符合 ${renderer} 要求（见 renderer-selection.md 状态形状表）。`, step.id);
    }

    // 规则 8：activeTargets 都在该步状态的目标池内
    const pool = targetPoolFor(renderer, step.state);
    for (const target of step.activeTargets ?? []) {
      if (target !== undefined && !pool.includes(target)) {
        push("error", 8, `activeTargets 中的 "${target}" 不在该步状态的目标池内。`, step.id);
      }
    }

    // 规则 9：含 expectedAction 的步骤不是最后一步
    if (step.expectedAction) {
      hasInteractiveStep = true;
      if (index === steps.length - 1) {
        push("error", 9, "该步含 expectedAction 却是最后一步，操作后无推进路径。", step.id);
      }
    }
  }

  // 规则 10 (warn)：整个 spec 至少一步可交互
  if (!hasInteractiveStep) {
    push("warn", 10, "没有任何步骤含 expectedAction，互动可能退化成纯自动演示。");
  }

  return { ok: issues.every((issue) => issue.severity !== "error"), issues, stepCount };
}

export type ValidateAllEntry = {
  name: string;
  spec: InteractionSpec;
};

export function validateAll(entries: ValidateAllEntry[]): Array<ValidateAllEntry & { result: ValidationResult }> {
  return entries.map((entry) => ({ ...entry, result: validateSpec(entry.spec) }));
}
