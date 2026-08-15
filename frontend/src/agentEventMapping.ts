/**
 * 把 opencode 的 SSE 事件流映射为前端 agent 面板状态：
 *  - 五步卡契约 { step, status, summary }（由 prompt 里的 〔阶段标记〕 驱动）
 *  - 工具流时间线（思考回合 / shell 命令 / skill 加载 / 消息）
 *
 * 事件契约（opencode 1.18 serve 实测）：
 *  - 文本流走 message.part.updated（完整 text）/ message.part.delta（增量）
 *  - 工具调用走 message.part.updated（part.type="tool"，bash/skill/read 等）
 *  - 回合边界走 message.updated（info.role=assistant）
 *  - 产物文件走 file.edited / part.type="file"
 *  - 完成走 session.idle，失败走 session.error
 * 注意：文档里的 session.next.* 事件在该版本 serve 上**不会触发**，不要依赖。
 *
 * 纯函数 reducer，便于测试与跨步复用。所有状态用不可变更新。
 */

import { ELICIT_STEPS, SOLVE_STEPS, VIDEO_STEPS, type AgentMode } from "./agentPrompt";

export type AgentStepKey =
  | "elicit"
  | "design-doc"
  | "spec-match"
  | "produce"
  | "verify"
  | "analyze"
  | "solve"
  | "design"
  | "skeleton-match"
  | "render";

export type AgentStepStatus = "pending" | "running" | "done";

/** 五步卡事件契约（与 Skill / GenerateAgentPage 既有契约一致）。 */
export type AgentEvent = {
  step: AgentStepKey;
  status: AgentStepStatus;
  summary: string;
};

export type ToolFlowItem =
  | { kind: "turn"; title: string; detail?: string; files?: string[]; messageId?: string; ts: number }
  | { kind: "shell"; command: string; output?: string; status?: ToolStatus; callID?: string; ts: number }
  | { kind: "skill"; name: string; ts: number }
  | { kind: "agent"; text: string; output?: string; status?: ToolStatus; ts: number }
  | { kind: "reasoning"; text: string; partId?: string; stepKey?: string; ts: number };

/** 工具调用状态（供状态徽章显示，参考 cherry-studio 的 ToolStatusIndicator）。 */
export type ToolStatus = "running" | "done" | "error";

export type AgentRunState = {
  /** 已到达的步骤（运行到哪一步就加入哪一步，初始为空，前端逐张显示）。 */
  steps: AgentStepKey[];
  /** 每步当前状态。 */
  statuses: Record<string, AgentStepStatus>;
  /** 每步最终摘要。 */
  summaries: Record<string, string>;
  /** 当前 running 步的实时摘要（每次文本 delta 更新）。 */
  runningSummary: string;
  /** 工具流时间线。 */
  flow: ToolFlowItem[];
  /** 全部完成。 */
  done: boolean;
  error?: string;
  /** 本次生成产出的 agent-output 文件。 */
  producedFiles: string[];
  /** Agent 完整原文（assistant 可见文本拼接，供"原文输出"面板查看运行细节）。 */
  fullText: string;
  /** 教研提需 brainstorm 追问阶段：是否进行中（进行中时 session.idle = 本轮结束，不是生成完成）。 */
  brainstormActive: boolean;
  /** 追问阶段当前轮的 assistant 文本累积（实时打字稿，供 chat 气泡显示）。 */
  brainstormPendingText: string;
  /** 追问阶段当前轮是否已结束（收到 session.idle 且 brainstormActive）。 */
  brainstormTurnEnded: boolean;
  /** Agent 在 verify 后输出的话题短名（〔title〕…〔/title〕 提取，作为历史话题名）。 */
  generatedTitle: string;
  /** 内部：追问阶段当前轮已收到的 text part ID（用于拼接本轮文本，跨轮清零）。 */
  _brainstormPartIds: string[];
  /** 内部：跨分片文本缓冲（按 partID 聚合后的拼接串）。 */
  _textBuffer: string;
  /** 内部：当前 running 步。 */
  _runningStep?: AgentStepKey;
  /** 内部：当前模式的完整步骤序列（标记合法性判断 / 完成判定用，前端不直接渲染）。 */
  _availableSteps: AgentStepKey[];
  /** 内部：messageID → role（区分 user/assistant，只扫 assistant 文本）。 */
  _messageRoles: Record<string, string>;
  /** 内部：partID → 已聚合文本（assistant 的 text part）。 */
  _partText: Record<string, string>;
  /** 内部：text part 出现顺序（保证摘要拼接顺序）。 */
  _partOrder: string[];
  /** 内部：partID → part type（跳过 reasoning/step-start 等）。 */
  _partType: Record<string, string>;
  /** 内部：partID → 已聚合的 reasoning 思考文本（流式拼接）。 */
  _reasoningText: Record<string, string>;
  /** 内部：reasoning part 出现顺序。 */
  _reasoningOrder: string[];
};

export type OpenCodeSseEvent = {
  id?: string;
  type: string;
  properties: Record<string, unknown>;
};

export function createInitialState(mode: AgentMode): AgentRunState {
  // steps 初始为空——前端不再写死五步，运行到哪一步（出现阶段标记）才加入哪一步。
  const available =
    mode === "elicit" ? [...ELICIT_STEPS] : mode === "solve" ? [...SOLVE_STEPS] : [...VIDEO_STEPS];
  return {
    steps: [],
    statuses: {},
    summaries: {},
    runningSummary: "",
    flow: [],
    done: false,
    producedFiles: [],
    fullText: "",
    brainstormActive: false,
    brainstormPendingText: "",
    brainstormTurnEnded: false,
    generatedTitle: "",
    _brainstormPartIds: [],
    _textBuffer: "",
    _availableSteps: available as AgentStepKey[],
    _messageRoles: {},
    _partText: {},
    _partOrder: [],
    _partType: {},
    _reasoningText: {},
    _reasoningOrder: [],
  };
}

/** 追问控制：进入 brainstorm 阶段（session.idle 语义切为"本轮结束"）。 */
export function activateBrainstorm(state: AgentRunState): AgentRunState {
  return {
    ...state,
    brainstormActive: true,
    brainstormPendingText: "",
    brainstormTurnEnded: false,
    _brainstormPartIds: [],
  };
}

/** 追问控制：老师发送答案/开始生成前调用，清空本轮 pending 与结束标志（保持 active）。 */
export function resetBrainstormTurn(state: AgentRunState): AgentRunState {
  return {
    ...state,
    brainstormPendingText: "",
    brainstormTurnEnded: false,
    _brainstormPartIds: [],
  };
}

/** 追问控制：本轮 agent 问题已提交为气泡后调用，清 pending 但保留 turnEnded（composer 保持可用）。 */
export function commitBrainstormTurn(state: AgentRunState): AgentRunState {
  return {
    ...state,
    brainstormPendingText: "",
    _brainstormPartIds: [],
  };
}

/** 追问控制：结束 brainstorm，进入正式生成（session.idle 恢复为"生成完成"）。 */
export function endBrainstorm(state: AgentRunState): AgentRunState {
  return {
    ...state,
    brainstormActive: false,
    brainstormPendingText: "",
    brainstormTurnEnded: false,
    _brainstormPartIds: [],
  };
}

/** 解析一个 SSE data 帧（"data: {...}" 中的 JSON）。 */
export function parseSseData(line: string): OpenCodeSseEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as OpenCodeSseEvent;
    return typeof parsed?.type === "string" ? parsed : null;
  } catch {
    return null;
  }
}

const STAGE_MARK_RE = /〔([a-zA-Z-]+)(✓)?〕/g;

/**
 * 在文本流中检测阶段标记，返回 [{ key, done, index, endIndex }]。
 * 标记格式：〔produce〕 开始 / 〔produce✓〕 完成。
 */
export function detectStageMarks(text: string): Array<{ key: string; done: boolean; index: number; endIndex: number }> {
  const marks: Array<{ key: string; done: boolean; index: number; endIndex: number }> = [];
  STAGE_MARK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STAGE_MARK_RE.exec(text)) !== null) {
    marks.push({ key: match[1], done: Boolean(match[2]), index: match.index, endIndex: match.index + match[0].length });
  }
  return marks;
}

const SKILL_CONTENT_RE = /<skill_content\s+name="([^"]+)"/;

export function reduceAgentEvent(prev: AgentRunState, event: OpenCodeSseEvent, sessionId?: string): AgentRunState {
  const props = event.properties ?? {};
  // 全局事件（server.* / file.edited）不带 sessionID；其余按会话过滤。
  // file.edited 是产物落盘信号（属性只有 file 路径，无 sessionID），必须放行。
  const evtSession = typeof props.sessionID === "string" ? props.sessionID : undefined;
  if (sessionId && evtSession && evtSession !== sessionId) return prev;
  if (!evtSession && !/server\./.test(event.type) && event.type !== "file.edited") return prev;

  const next: AgentRunState = {
    ...prev,
    steps: [...prev.steps],
    _availableSteps: [...prev._availableSteps],
    flow: prev.flow,
    producedFiles: prev.producedFiles,
    statuses: { ...prev.statuses },
    summaries: { ...prev.summaries },
    runningSummary: prev.runningSummary,
    fullText: prev.fullText,
    brainstormActive: prev.brainstormActive,
    brainstormPendingText: prev.brainstormPendingText,
    brainstormTurnEnded: prev.brainstormTurnEnded,
    generatedTitle: prev.generatedTitle,
    _brainstormPartIds: [...prev._brainstormPartIds],
    _textBuffer: prev._textBuffer,
    _runningStep: prev._runningStep,
    _messageRoles: { ...prev._messageRoles },
    _partText: { ...prev._partText },
    _partOrder: prev._partOrder,
    _partType: { ...prev._partType },
    _reasoningText: { ...prev._reasoningText },
    _reasoningOrder: prev._reasoningOrder,
  };

  const ts = Date.now();

  switch (event.type) {
    // ---- 回合边界：assistant 消息开始 -> 新思考回合 ----
    case "message.updated": {
      const info = props.info as Record<string, unknown> | undefined;
      const role = typeof info?.role === "string" ? info.role : undefined;
      const messageId = typeof info?.id === "string" ? info.id : undefined;
      if (messageId && role) next._messageRoles[messageId] = role;
      // 模型调用失败：assistant 消息带 error 字段（如证书验证错误/API key 无效）。
      // 必须立刻把错误呈现给用户，否则前端会无限卡在"等待首个阶段…"。
      const infoError = (info?.error ?? undefined) as Record<string, unknown> | undefined;
      if (role === "assistant" && infoError) {
        next.error = `模型调用失败：${extractErrorMessage(infoError)}`;
        next.statuses = markAllRunningDone(next);
        next.done = true;
        break;
      }
      if (role === "assistant") {
        const agent = typeof info?.agent === "string" ? info.agent : "agent";
        // opencode 会对同一个 assistant 消息发多次 message.updated 事件，
        // 必须按 messageId 去重，否则一个思考回合会重复出现多条"思考回合"。
        if (!messageId || !next.flow.some((item) => item.kind === "turn" && item.messageId === messageId)) {
          next.flow = [...next.flow, { kind: "turn", title: `${agent} 思考回合`, messageId, ts }];
        }
        // 动态步骤：steps 里已有未完成步时才激活，让工具阶段有反馈；
        // 步骤为空时等第一个阶段标记（〔elicit〕/〔analyze〕）出现再显示第一步。
        if (!next._runningStep || next.statuses[next._runningStep] === "done") {
          const firstPending = next.steps.find((s) => next.statuses[s] !== "done");
          if (firstPending) {
            next._runningStep = firstPending as AgentStepKey;
            next.statuses[firstPending as AgentStepKey] = "running";
            next.runningSummary = "Agent 正在分析并读取参考资料…";
          }
        }
      }
      break;
    }

    // ---- 文本/工具/文件 part ----
    case "message.part.updated": {
      const part = (props.part ?? {}) as Record<string, unknown>;
      const partType = typeof part.type === "string" ? part.type : "";
      const partId = typeof part.id === "string" ? part.id : "";
      const messageId = typeof part.messageID === "string" ? part.messageID : "";
      if (partId) next._partType[partId] = partType;
      if (partType === "text") {
        // 只聚合 assistant 的可见文本（user 回显含阶段序列字面量，不能扫）
        const role = next._messageRoles[messageId];
        const text = typeof part.text === "string" ? part.text : "";
        if (role === "assistant") {
          if (partId) {
            next._partText[partId] = text;
            if (!next._partOrder.includes(partId)) next._partOrder = [...next._partOrder, partId];
          }
          // 原文输出：assistant 可见文本按序拼接（供"查看原文"面板）
          next.fullText = joinFullText(next);
          rebuildTextBuffer(next);
          applyMarksFromBuffer(next);
          // 追问阶段：累积本轮 agent 文本（实时打字稿）
          if (next.brainstormActive) accumulateBrainstormText(next);
        }
      } else if (partType === "tool") {
        handleToolPart(next, part, ts);
      } else if (partType === "file") {
        const filename = typeof part.filename === "string" ? part.filename : "";
        if (filename) next.producedFiles = addFile(next.producedFiles, filename);
      } else if (partType === "reasoning") {
        // 思考过程：流式文本可能分片到达，这里记录/覆盖聚合，delta 再补增量。
        const rtext = typeof part.text === "string" ? part.text : "";
        if (partId) {
          next._reasoningText[partId] = rtext;
          if (!next._reasoningOrder.includes(partId)) {
            next._reasoningOrder = [...next._reasoningOrder, partId];
            // 首次出现：把思考条目加进时间线，并记录所属阶段（stepKey），前端按阶段分组展示
            next.flow = [...next.flow, { kind: "reasoning", text: rtext, partId, stepKey: next._runningStep, ts }];
          } else {
            updateReasoningItem(next, partId);
          }
        }
      }
      break;
    }

    // ---- 流式增量 ----
    case "message.part.delta": {
      const partId = typeof props.partID === "string" ? props.partID : "";
      const messageId = typeof props.messageID === "string" ? props.messageID : "";
      const field = typeof props.field === "string" ? props.field : "";
      const delta = typeof props.delta === "string" ? props.delta : "";
      if (field !== "text" || !partId) break;
      const partType = next._partType[partId];
      if (partType === "text" && next._messageRoles[messageId] === "assistant") {
        // 可见文本：聚合供阶段标记 + 原文输出
        next._partText[partId] = (next._partText[partId] ?? "") + delta;
        next.fullText = joinFullText(next);
        rebuildTextBuffer(next);
        applyMarksFromBuffer(next);
        // 追问阶段：累积本轮 agent 文本（实时打字稿）
        if (next.brainstormActive) accumulateBrainstormText(next);
      } else if (partType === "reasoning") {
        // 思考过程：流式增量拼进对应条目
        next._reasoningText[partId] = (next._reasoningText[partId] ?? "") + delta;
        updateReasoningItem(next, partId);
      }
      break;
    }

    // ---- 产物文件 ----
    case "file.edited": {
      const file = typeof props.file === "string" ? props.file : "";
      if (file) next.producedFiles = addFile(next.producedFiles, file);
      break;
    }

    // ---- 完成 / 失败 ----
    case "session.idle": {
      if (next.brainstormActive) {
        // 追问阶段：session.idle = 本轮结束（agent 问完一个问题在等回答），不是生成完成
        next.brainstormTurnEnded = true;
      } else {
        next.done = true;
      }
      break;
    }
    case "session.error": {
      next.error = `agent 会话失败：${extractErrorMessage(props.error as Record<string, unknown> | undefined)}`;
      next.statuses = markAllRunningDone(next);
      next.done = true;
      break;
    }
    // ---- 连接建立：更新预热占位为已连接 ----
    case "server.connected": {
      const flow = [...next.flow];
      if (flow.length > 0 && flow[0].kind === "agent" && flow[0].text.startsWith("正在建立")) {
        flow[0] = { ...flow[0], text: "已连接 Agent，任务已提交，开始执行…" };
      }
      next.flow = flow;
      if (
        next._runningStep &&
        next.statuses[next._runningStep] === "running" &&
        next.runningSummary === "正在准备生成环境…"
      ) {
        next.runningSummary = "Agent 已就绪，开始处理任务…";
      }
      break;
    }
    default:
      break;
  }

  return next;
}

/** 追问阶段：把当前轮已收到的 assistant text part 拼接为实时打字稿。 */
function accumulateBrainstormText(state: AgentRunState): void {
  const partId = state._partOrder[state._partOrder.length - 1];
  if (partId && !state._brainstormPartIds.includes(partId)) {
    state._brainstormPartIds = [...state._brainstormPartIds, partId];
  }
  state.brainstormPendingText = state._brainstormPartIds
    .map((id) => state._partText[id] ?? "")
    .join("\n")
    .slice(-4000);
}

/** bash/skill 等工具 part -> 时间线条目，并驱动五步卡的动态反馈。 */
function handleToolPart(state: AgentRunState, part: Record<string, unknown>, ts: number): void {
  const tool = typeof part.tool === "string" ? part.tool : "";
  const callID = typeof part.callID === "string" ? part.callID : "";
  const st = (part.state ?? {}) as Record<string, unknown>;
  const status = typeof st.status === "string" ? st.status : "";
  const input = (st.input ?? {}) as Record<string, unknown>;

  // 动态反馈：agent 在干活时（尚无阶段标记文本）用工具动作填充 running 摘要，
  // 让五步卡"转圈"的同时告诉用户它正在做什么。
  const activity = toolActivityText(tool, input);
  if (activity && state._runningStep && state.statuses[state._runningStep] === "running") {
    state.runningSummary = activity;
  }

  if (tool === "bash") {
    const command = typeof input.command === "string" ? input.command : "";
    if (!command) return;
    const flowStatus: ToolStatus = status === "error" ? "error" : status === "completed" ? "done" : "running";
    const existing = state.flow.find((item) => item.kind === "shell" && item.callID === callID);
    if (existing && existing.kind === "shell") {
      // 命令已在：更新状态 + 补输出
      let updated = { ...existing, status: flowStatus };
      if (status === "completed" || status === "error") {
        const meta = (st.metadata ?? {}) as Record<string, unknown>;
        const output = typeof st.output === "string" ? st.output : typeof meta.output === "string" ? meta.output : "";
        if (output) updated = { ...updated, output: output.slice(0, 4000) };
      }
      state.flow = state.flow.map((item) =>
        item.kind === "shell" && item.callID === callID ? updated : item,
      );
    } else {
      state.flow = [...state.flow, { kind: "shell", command: command.slice(0, 120), callID, status: flowStatus, ts }];
    }
  } else if (tool === "skill") {
    const name =
      typeof input.name === "string" ? input.name : "algorithm-interactive-builder";
    if (!state.flow.some((item) => item.kind === "skill" && item.name === name)) {
      state.flow = [...state.flow, { kind: "skill", name, ts }];
    }
    attachTurnDetail(state, `加载 skill：${name}`);
  } else {
    // read / glob / write / edit 等：pending 时 input 为空，completed 才有 filePath/pattern。
    // 有目标就确保时间线上有条目，completed 时把工具输出（读到的内容/查找结果）也存进去。
    const target = toolTarget(tool, input);
    const label = toolLabel(tool);
    const entryText = target ? `${label}${target}` : "";
    const flowStatus: ToolStatus = status === "error" ? "error" : status === "completed" ? "done" : "running";
    if (target) {
      attachTurnDetail(state, entryText);
    }
    // 有条目才记（pending 阶段 input 可能为空导致 target 空，此时不建条目）
    if (target && !state.flow.some((item) => item.kind === "agent" && item.text === entryText)) {
      state.flow = [...state.flow, { kind: "agent", text: entryText, status: flowStatus, ts }];
    }
    // 输出内容：completed 的 read/glob 把 output 附加到该 agent 条目
    if (target && (status === "completed" || status === "error") && (tool === "read" || tool === "glob")) {
      const meta = (st.metadata ?? {}) as Record<string, unknown>;
      const output = typeof st.output === "string" ? st.output : typeof meta.output === "string" ? meta.output : "";
      for (let i = state.flow.length - 1; i >= 0; i -= 1) {
        const item = state.flow[i];
        if (item.kind === "agent" && item.text === entryText) {
          const flow = [...state.flow];
          flow[i] = { ...item, status: flowStatus, output: output ? output.slice(0, 4000) : item.output };
          state.flow = flow;
          break;
        }
      }
    }
  }

  if (tool === "write") {
    // 写文件工具：file.edited 信号之外的兜底（部分版本可能不发 file.edited）
    if (typeof input.filePath === "string") {
      state.producedFiles = addFile(state.producedFiles, input.filePath);
    }
  }
}

/** 工具动作的中文标签（用于工具流与动态摘要）。 */
function toolLabel(tool: string): string {
  if (tool === "read") return "读取 ";
  if (tool === "glob") return "查找 ";
  if (tool === "write") return "写入 ";
  if (tool === "edit") return "编辑 ";
  if (tool === "bash") return "运行命令 ";
  return `调用 ${tool} `;
}

/** 工具的目标（文件名/pattern），只取短名便于时间线展示。 */
function toolTarget(tool: string, input: Record<string, unknown>): string {
  if (tool === "read" || tool === "write" || tool === "edit") {
    if (typeof input.filePath === "string") return input.filePath.split(/[\\/]/).pop() ?? input.filePath;
  }
  if (tool === "glob") {
    if (typeof input.pattern === "string") return input.pattern;
  }
  return "";
}

/** 工具活动 → 五步卡 running 摘要的一句话反馈。 */
function toolActivityText(tool: string, input: Record<string, unknown>): string | null {
  if (tool === "read") {
    const fp = typeof input.filePath === "string" ? input.filePath : "";
    if (fp) return `正在读取 ${fp.split(/[\\/]/).pop()}…`;
  }
  if (tool === "glob") return "正在查找项目文件…";
  if (tool === "skill") return "正在加载 Skill 指南…";
  if (tool === "bash") return "正在运行校验命令…";
  if (tool === "write") return "正在写入 spec 文件…";
  return null;
}

/** 给最近的、还没有 detail 的思考回合补一条内容，避免连续空回合。
 *  同一 detail 已出现过则跳过，避免"反复读取同一文件"刷屏。 */
function attachTurnDetail(state: AgentRunState, detail: string): void {
  if (state.flow.some((item) => item.kind === "turn" && item.detail === detail)) return;
  const flow = state.flow;
  for (let i = flow.length - 1; i >= 0; i -= 1) {
    const item = flow[i];
    if (item.kind === "turn" && !item.detail) {
      flow[i] = { ...item, detail };
      state.flow = flow;
      return;
    }
  }
}

/** 用 partID 的聚合思考文本更新时间线里对应的 reasoning 条目。 */
function updateReasoningItem(state: AgentRunState, partId: string): void {
  const text = state._reasoningText[partId] ?? "";
  const clipped = text.slice(-8000);
  const flow = state.flow.map((item) =>
    item.kind === "reasoning" && item.partId === partId && item.text !== clipped
      ? { ...item, text: clipped }
      : item,
  );
  state.flow = flow;
}

/** 把已聚合的 assistant 文本 part 按顺序拼成 _textBuffer。 */
function rebuildTextBuffer(state: AgentRunState): void {
  state._textBuffer = state._partOrder
    .map((id) => state._partText[id] ?? "")
    .join("\n")
    .slice(-12000);
}

/** 把已聚合的 assistant 文本 part 按顺序拼接成完整原文（限长，供展示面板）。 */
function joinFullText(state: AgentRunState): string {
  return state._partOrder
    .map((id) => state._partText[id] ?? "")
    .join("\n\n")
    .slice(-60000);
}

/** 提取 [start, end) 区间的步骤摘要（去掉标记本身与冒号前缀）。 */
function extractSummary(buffer: string, start: number | undefined, end: number): string {
  // start 为空 = 该步只出现了完成标记、没有独立的开始标记（真实 agent 常把 elicit 的
  // 自问自答结论和 〔elicit✓〕 放在同一条消息里）：回退取该标记之前的文本作摘要，
  // 避免步骤卡上显示"已完成"空摘要、追问过程完全不可见。
  const from = start ?? 0;
  return buffer
    .slice(from, end)
    .trim()
    .replace(/^[:：]\s*/, "")
    .slice(0, 200);
}

/** 话题短名标记：〔title〕…〔/title〕，verify 后由 Agent 输出，作为历史话题名。 */
const TITLE_MARK_RE = /〔title〕([\s\S]*?)〔\/title〕/;

/** 标题清洗：去首尾空白 + 常见标点（含全角），截断 ≤30 字。 */
function sanitizeTitle(raw: string): string {
  return raw
    .replace(/[　\s、。，；：“”‘’（）【】《》！？!.,;:!?()\[\]{}#*\-_]/g, "")
    .trim()
    .slice(0, 30);
}

/** 从文本缓冲里提取所有阶段标记并推进步骤卡状态与摘要。
 *  步骤是动态的：出现哪个标记，就把哪一步（含跳过的前序步）加入显示列表。 */
function applyMarksFromBuffer(state: AgentRunState): void {
  const buffer = state._textBuffer;
  const marks = detectStageMarks(buffer);

  // 话题短名：首次出现非空标题时写入（与阶段标记无关，放早返回之前）
  if (!state.generatedTitle) {
    const m = TITLE_MARK_RE.exec(buffer);
    if (m) {
      const t = sanitizeTitle(m[1]);
      if (t) state.generatedTitle = t;
    }
  }

  if (marks.length === 0) return;

  // 记录每个 key 最近一次"开始"标记的位置，用于提取该步摘要。
  const startIndexByKey = new Map<string, number>();
  for (const mark of marks) {
    if (mark.done) continue;
    startIndexByKey.set(mark.key, mark.endIndex);
  }

  // 1) 动态加入：本次出现的最靠后合法步骤 -> 把该步及其之前的未显示步补进 steps
  //    （保证链条完整，同时不提前显示未到达的步骤）
  let maxPos = -1;
  for (const mark of marks) {
    const pos = state._availableSteps.indexOf(mark.key as AgentStepKey);
    if (pos >= 0 && pos > maxPos) maxPos = pos;
  }
  if (maxPos >= 0) {
    const steps = [...state.steps];
    for (let i = 0; i <= maxPos; i += 1) {
      const k = state._availableSteps[i];
      if (!steps.includes(k)) steps.push(k);
    }
    state.steps = steps;
  }

  // 2) 推进状态
  for (const mark of marks) {
    const key = mark.key as AgentStepKey;
    if (!state._availableSteps.includes(key)) continue;
    if (mark.done) {
      state.statuses[key] = "done";
      const start = startIndexByKey.get(key);
      // 无独立开始标记（agent 常把 elicit 的自问自答结论和 〔elicit✓〕 放同一条消息）：
      // 先取 ✓ 之前的文本，没有则取 ✓ 之后到下一个标记之间的文本，保证追问内容可见。
      let summary = extractSummary(buffer, start, mark.index);
      if (!summary && start === undefined) {
        const nextMark = marks.find((m) => m.index > mark.index);
        summary = extractSummary(buffer, mark.endIndex, nextMark ? nextMark.index : buffer.length);
      }
      if (summary) state.summaries[key] = summary;
      // 跳步兜底：模型跳过中间步骤时，把该步之前 available 中未 done 的补 done，
      // 避免步骤链永远停在"等待"。
      const idx = state._availableSteps.indexOf(key);
      for (let i = 0; i < idx; i += 1) {
        const k = state._availableSteps[i];
        if (state.statuses[k] !== "done") {
          state.statuses[k] = "done";
          if (!state.summaries[k]) state.summaries[k] = "（本步并入后续步骤完成）";
        }
      }
    } else {
      // 新阶段开始：把旧的 running 标为 done（并提取它的摘要），再标新 running
      if (state._runningStep && state._runningStep !== key && state.statuses[state._runningStep] === "running") {
        const prevSummary = extractSummary(buffer, startIndexByKey.get(state._runningStep), mark.index);
        if (prevSummary) state.summaries[state._runningStep] = prevSummary;
        state.statuses[state._runningStep] = "done";
      }
      state.statuses[key] = "running";
      state._runningStep = key as AgentStepKey;
      // 新阶段初始清空实时摘要，等模型文本或工具活动填充
      state.runningSummary = "";
    }
  }

  // 当前 running 步的实时摘要 = 最后一次"开始"标记之后的文本
  // 若无未完成标记（工具阶段），保留工具活动填充的摘要，不覆盖。
  const lastStart = [...marks].reverse().find((m) => !m.done);
  if (lastStart && lastStart.key === state._runningStep) {
    state.runningSummary = buffer.slice(lastStart.endIndex).trim().slice(0, 300);
  }

  // 完成：模式序列的最后一步 done（agent 跑到最后一步即完成）
  const lastKey = state._availableSteps[state._availableSteps.length - 1];
  if (state.statuses[lastKey] === "done") state.done = true;
}

function markAllRunningDone(state: AgentRunState): Record<string, AgentStepStatus> {
  const statuses = { ...state.statuses };
  for (const key of Object.keys(statuses)) {
    if (statuses[key] === "running") statuses[key] = "done";
  }
  return statuses;
}

/** 从 opencode 的错误对象里提取可读消息（支持 {name,data:{message}} / {message} / string）。 */
function extractErrorMessage(err: Record<string, unknown> | undefined): string {
  if (!err) return "unknown error";
  if (typeof err === "string") return err;
  const data = err.data as Record<string, unknown> | undefined;
  if (typeof data?.message === "string" && data.message) return data.message;
  if (typeof err.message === "string" && err.message) return err.message;
  if (typeof err.name === "string") return err.name;
  try {
    return JSON.stringify(err).slice(0, 200);
  } catch {
    return "unknown error";
  }
}

/** 只记录 agent-output 或 Spec.ts 产物，避免把无关文件算进来。 */
function addFile(list: string[], file: string): string[] {
  const normalized = file.replace(/\\/g, "/");
  if (!normalized.includes("agent-output") && !normalized.endsWith("Spec.ts")) return list;
  return [...new Set([...list, normalized])];
}

/** 工具流里最后一条 turn 的文本摘要（用于完成卡片）。 */
export function latestAgentText(flow: ToolFlowItem[]): string | undefined {
  for (let i = flow.length - 1; i >= 0; i -= 1) {
    const item = flow[i];
    if (item.kind === "agent") return item.text;
    if (item.kind === "turn") return item.detail;
  }
  return undefined;
}
