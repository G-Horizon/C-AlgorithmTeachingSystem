import {
  Bot,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  FileText,
  FlaskConical,
  Loader2,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AgentToolFlow from "./AgentToolFlow";
import { MarkdownText } from "./MarkdownText";
import { loadSavedProvider, saveProviderToBackend } from "./agentProvider";
import {
  buildAgentPrompt,
  buildBrainstormAnswerPrompt,
  buildBrainstormGeneratePrompt,
  buildBrainstormInitPrompt,
  buildVideoPrompt,
  extractBrainstormOptions,
  stripBrainstormMarkers,
  type AgentMode,
  type BrainstormQa,
  type ProblemStatement,
} from "./agentPrompt";
import { EXAMPLE_PROBLEMS, type ExampleProblem } from "./exampleProblems";
import { parseProblemMarkdown } from "./parseProblemMarkdown";
import {
  activateBrainstorm,
  commitBrainstormTurn,
  createInitialState,
  endBrainstorm,
  parseSseData,
  reduceAgentEvent,
  resetBrainstormTurn,
  type AgentRunState,
} from "./agentEventMapping";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

/**
 * 生成一个 16 位 hex 隔离目录 ID（本次请求专属）。
 * 前 8 位 = 毫秒时间戳 hex（随时间递增），后 8 位随机。这样目录名倒序 = 新生成优先，
 * 与后端 list_outputs / 产物页的"hex 倒序 = 最新"排序一致（纯随机 hex 无时序，排序会乱）。
 */
function generateHexId(): string {
  const ts = Date.now().toString(16).padStart(8, "0").slice(-8);
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return ts + rand;
}

/** 历史话题（一次生成运行）：来自后端 /api/agent/runs。 */
type RunRecord = {
  hex_id: string;
  mode: AgentMode;
  title: string;
  status: "generating" | "done" | "error";
  created_at: number;
  files: string[];
};

/** 目录时间 → 显示标签：今天显示 HH:MM，昨天显示"昨天"，更早显示 M/D。 */
function runTimeLabel(ts: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "昨天";
  return d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

/** 从隔离目录路径里取 hex 段（frontend/src/agent-output/<user>/<hex> → hex）。 */
function hexOfDir(dir: string): string {
  const parts = dir.split("/");
  return parts[parts.length - 1] ?? "";
}

const AGENT_MODES: { key: AgentMode; label: string; hint: string }[] = [
  { key: "elicit", label: "教研提需", hint: "追问教研老师，按五步流程生产互动" },
  { key: "solve", label: "习题求解", hint: "AI 自己解题并通过判题，再交互呈现" },
  { key: "video", label: "视频生成", hint: "输入需求，六步生成 Manim 教学视频" },
];

const STEP_TITLES: Record<string, string> = {
  elicit: "思路追问",
  "design-doc": "交互设计文档",
  "spec-match": "设计规范匹配",
  produce: "互动组件生产",
  verify: "接入与验证",
  analyze: "题目分析",
  solve: "代码求解与判题",
  design: "交互设计",
  "skeleton-match": "骨架匹配",
  render: "渲染 480p15",
};

const STEP_RUNNING_HINT: Record<string, string> = {
  elicit: "正在追问教研需求、明确教学目标…",
  "design-doc": "正在整理交互设计文档…",
  "spec-match": "正在按决策表选择渲染器…",
  produce: "正在生成互动 spec…",
  verify: "正在校验 spec 并准备接入…",
  analyze: "正在分析题目思路…",
  solve: "正在写解并提交判题…",
  design: "正在把解题过程映射为交互设计…",
  "skeleton-match": "正在按视频设计文档选择骨架模板…",
  render: "正在渲染 480p15 审片版（复杂场景可能超过 15 分钟，请耐心等待）…",
};

/** 教研提需：从模板开始（点击把模板需求填入文本框，可再修改）。 */
const REQUIREMENT_TEMPLATES = [
  {
    id: "bubble-sort",
    title: "冒泡排序",
    text: `## 目标课时
冒泡排序

## 需求
让孩子通过拖拽相邻数字比较并交换，亲眼看到"每一轮把最大的数冒到最后"，理解冒泡排序的过程。

## 其它说明
已有视频和讲义，需要可操作的互动实验来衔接：孩子先自己动手试，再看自动演示。`,
  },
  {
    id: "selection-sort",
    title: "选择排序",
    text: `## 目标课时
选择排序

## 需求
让孩子每轮点选出最小的数放到最前面，体会"选择排序"的思路：每一轮找最小，放到已排序区末尾。

## 其它说明
4-6 年级学生，已掌握数组与循环；数据用 5~8 个，带故事感更好。`,
  },
  {
    id: "insertion-sort",
    title: "插入排序",
    text: `## 目标课时
插入排序

## 需求
让孩子像插扑克牌一样，把每个数拖到已排序区里正确的位置，体会插入排序的"边拿边排"。

## 其它说明
希望有错误操作的引导提示（拖太远给台阶），完成时有成就感反馈。`,
  },
  {
    id: "merge-sort",
    title: "归并排序",
    text: `## 目标课时
归并排序

## 需求
让孩子先把序列拆到最小，再两两合并成有序，体会分治与归并的思路。

## 其它说明
已有视频，需要互动衔接；孩子对"递归拆分"比较陌生，需要分步清晰、有进度反馈。`,
  },
];

/** 视频生成：从模板开始（点击把模板需求填入文本框，可再修改）。 */
const VIDEO_REQUIREMENT_TEMPLATES = [
  {
    id: "video-bubble-sort",
    title: "冒泡排序视频",
    text: `## 目标课时
冒泡排序

## 需求
做一支冒泡排序教学视频：横排数组格，指针逐对比较相邻数字，大的冒到右侧；每轮结束最大的数固定到右侧已排序区（绿色）。画面要清楚展示"每一轮把最大值冒到底"。

## 其它说明
4-6 年级学生，冒泡排序风格参考现有 C02-02 分镜；学生可见代码为双层 for + swap 的 C++。`,
  },
  {
    id: "video-selection-sort",
    title: "选择排序视频",
    text: `## 目标课时
选择排序

## 需求
做一支选择排序教学视频：每轮扫描选出最小值，用指针标注 minIndex 的更新过程，找到后把最小值与边界位置交换并固定为绿色已排序区。要体现"每轮找最小"的扫描感。

## 其它说明
参照现有 C02-04 选择排序风格；数据 5~7 个整数；学生可见代码含双重循环。`,
  },
  {
    id: "video-climb-stairs",
    title: "爬楼梯递推视频",
    text: `## 目标课时
爬楼梯（递推）

## 需求
做一支递推教学视频：n 级台阶，每次走 1 或 2 级，用状态格展示 f[i] = f[i-1] + f[i-2] 的递推过程，来源箭头标出每个状态从哪两个状态推来。

## 其它说明
4-6 年级，递推章节；参照 C03-03 分镜；表格/状态格主对象，递推式学生可见 C++。`,
  },
  {
    id: "video-bfs-grid",
    title: "迷宫 BFS 视频",
    text: `## 目标课时
广度优先搜索（网格）

## 需求
做一支 BFS 教学视频：网格迷宫，起点出发逐层向外扩展，队列按层序出队，已访问格标色，展示"按层扩散、先到先得"的搜索过程。

## 其它说明
参照 C08-03 分镜；网格主对象 + 队列可视化；学生可见代码含 queue 与 visited 数组。`,
  },
];

type ElicitPhase = "input" | "brainstorm" | "generate";

export default function GenerateAgentPage() {
  const [mode, setMode] = useState<AgentMode>("elicit");
  // 教研提需：老师输入的自由 Markdown 需求（可能模糊，由 Agent 追问细化）
  const [requirement, setRequirement] = useState("");
  // 教研提需流水线阶段：input(填需求) → brainstorm(追问) → generate(五步生成)
  const [phase, setPhase] = useState<ElicitPhase>("input");
  // 追问记录（问题 + 老师回答），同时驱动 chat 气泡与"开始生成"轮的整合
  const [qa, setQa] = useState<BrainstormQa[]>([]);
  // 追问 composer 草稿 / 发送中
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  // solve 模式：选中例题 / Markdown 导入
  const [selectedProblemId, setSelectedProblemId] = useState(EXAMPLE_PROBLEMS[0]?.id ?? "");
  const [importedMarkdown, setImportedMarkdown] = useState("");
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importedProblem, setImportedProblem] = useState<{ title: string; problem: ProblemStatement } | null>(null);
  const [runState, setRunState] = useState<AgentRunState>(() => createInitialState("elicit"));
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<{ dir: string; files: string[] } | null>(null);
  const [runLog, setRunLog] = useState<{ session_id: string; entries: string[]; exists: boolean } | null>(null);
  const [rawEvents, setRawEvents] = useState<string[]>([]);
  // 当前登录用户（用户层隔离键）：后端从 session 解析，前端用它拼产物目录
  const [currentUser, setCurrentUser] = useState("");
  // 历史话题（Cherry Studio 的 topic 概念）：后端 /api/agent/runs 返回，按时间倒序
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  // 当前话题高亮（进行中或刚点开的 run 的 hex 目录）
  const [activeRunHex, setActiveRunHex] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  // 本次生成（含追问会话）的隔离目录：elicit 建会话时确定，"开始生成"轮要写到同一目录。
  const outputDirRef = useRef<string | null>(null);
  // 防止 done/error effect 重复上报运行记录（React 严格模式 / effect 重跑防护）
  const runPostedRef = useRef(false);
  const navigate = useNavigate();
  // 标记本次生成已结束（done 或 error），用于 SSE 断开时不误报"连接已断开"。
  const doneRef = useRef(false);

  const selectedExample = EXAMPLE_PROBLEMS.find((item) => item.id === selectedProblemId);
  const finished = runState.done;

  /** 从需求 Markdown 的第一个标题推导课时名（无标题时回退"自定义课时"）。 */
  const requirementTitle = () => {
    const line = requirement
      .split(/\r?\n/)
      .find((item) => item.trim().startsWith("#"))
      ?.replace(/^#+\s*/, "")
      .trim();
    return line || "自定义课时";
  };

  /** 历史话题临时标题（Cherry 的本地截断阶段）：LLM 短名没出来前先用它。
   *  solve 用例题/导入题名；elicit 过滤模板泛标题，否则取首个有内容的行。 */
  const deriveTempTitle = (): string => {
    if (mode === "solve") return solveTarget?.title || "习题求解";
    const generic = /^(目标课时|课时|题目描述|题目|需求描述|问题描述)$/;
    for (const line of requirement.split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith("#")) {
        const title = t.replace(/^#+\s*/, "").trim();
        if (title && !generic.test(title)) return title.slice(0, 18);
      }
    }
    for (const line of requirement.split(/\r?\n/)) {
      const t = line.trim().replace(/^[#>*-]+\s*/, "");
      if (t && !generic.test(t)) return t.slice(0, 18);
    }
    return "自定义课时";
  };

  /** 拉取历史话题列表（挂载 / 模式切换 / 生成完成时刷新）。 */
  const fetchRuns = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/runs`);
      if (!response.ok) return;
      const data = (await response.json()) as { runs?: RunRecord[] };
      setRuns(Array.isArray(data.runs) ? data.runs : []);
    } catch {
      // 后端不可达时静默，话题列表保持空
    }
  };

  /** 把本次运行上报为一条历史话题（后端按 hex_id upsert），并刷新左侧列表。
   *  开始生成时上报 generating（用需求开头的临时标题，立刻可见），完成/失败时覆盖为 done/error。 */
  const reportRun = (hexId: string, title: string, status: RunRecord["status"]) => {
    fetch(`${API_BASE_URL}/api/agent/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hex_id: hexId, mode, title, status }),
    })
      .catch(() => {})
      .finally(() => void fetchRuns());
  };

  /** 追问阶段的聊天记录（问题 + 回答配对 + 可点选项），供渲染气泡与"开始生成"整合。 */
  const qaBubbles = useMemo(() => {
    const bubbles: Array<{ role: "agent" | "teacher"; text: string; options?: string[]; answer?: string }> = [];
    for (const item of qa) {
      bubbles.push({ role: "agent", text: item.question, options: item.options, answer: item.answer });
      if (item.answer) bubbles.push({ role: "teacher", text: item.answer });
    }
    return bubbles;
  }, [qa]);

  /** 当前轮 agent 流式文本（未剥标记，供解析选项）。 */
  const pendingRaw =
    runState.brainstormActive && runState.brainstormPendingText && !runState.brainstormTurnEnded
      ? runState.brainstormPendingText
      : "";
  /** 流式问题展示文本（剥掉 question/option 标记）。 */
  const pendingBubble = pendingRaw ? stripBrainstormMarkers(pendingRaw) : "";
  /** 流式问题里带出的可选项：先渲染成只读 chip，本轮结束后转可点按钮。 */
  const pendingOptions = pendingRaw ? extractBrainstormOptions(pendingRaw) : [];

  /** 是否展示五步卡/工具流运行视图（solve 全流程，或 elicit 追问收敛后的生成阶段）。
   *  solve 的 phase 恒为 "input"，用"是否已开始"区分起点面与运行视图。 */
  const showInputPane =
    phase === "input" && !generating && !runState.done && !runState.error && runState.steps.length === 0;
  const showRunView =
    (mode === "solve" || mode === "video" || (mode === "elicit" && phase === "generate")) && !showInputPane;

  /** 本次生成专属目录（outputDirRef）内的产物文件：直接定位到刚生成的内容，不靠"最新"猜。 */
  const thisRunFiles = useMemo(() => {
    if (!outputs || !outputDirRef.current) return [];
    const prefix = outputDirRef.current.replace(/^frontend\/src\//, "");
    return outputs.files.filter((file) => file.startsWith(`${prefix}/`));
  }, [outputs]);

  /** 底部 composer：输入框占位与禁用状态（按模式/阶段切换）。 */
  const composerPlaceholder =
    mode === "elicit"
      ? phase === "brainstorm"
        ? runState.brainstormTurnEnded
          ? "回答 Agent 的追问…（Enter 发送，Shift+Enter 换行）"
          : "Agent 正在提问…"
        : phase === "input"
          ? "用一段话（或 Markdown）描述你想做的互动课时，越具体越好…（Enter 开始追问）"
          : "生成中，Agent 正在生产互动实验…"
      : mode === "video"
        ? phase === "input"
          ? "用一段话（或 Markdown）描述你想制作的算法教学视频…（Enter 开始生成）"
          : "生成中，Agent 正在制作视频（渲染约需数分钟）…"
        : "习题求解由 AI 自动完成，无需输入";
  const composerDisabled =
    mode === "elicit"
      ? phase === "input"
        ? false
        : phase === "brainstorm"
          ? !runState.brainstormTurnEnded || sending
          : true
      : mode === "video"
        ? phase !== "input"
        : true;
  /** composer 输入框的 value/变更：input 阶段编辑需求，brainstorm/generate 阶段编辑回答草稿。 */
  const composerValue =
    (mode === "elicit" || mode === "video") && phase === "input" ? requirement : draft;
  const setComposerValue = (value: string) => {
    if ((mode === "elicit" || mode === "video") && phase === "input") setRequirement(value);
    else setDraft(value);
  };

  // solve 模式当前目标：导入题优先，否则选中例题
  const solveTarget = importedProblem
    ? importedProblem
    : selectedExample
      ? { title: selectedExample.title, problem: { statement: selectedExample.statement, inputFormat: selectedExample.inputFormat, outputFormat: selectedExample.outputFormat, constraints: selectedExample.constraints, samples: selectedExample.samples } }
      : null;

  // 切换模式/课时/重新生成时重置运行态（含追问流水线）
  const resetRun = (nextMode?: AgentMode) => {
    const m = nextMode ?? mode;
    closeEventSource();
    doneRef.current = false;
    runPostedRef.current = false;
    setRunState(createInitialState(m));
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    setGenerating(false);
    sessionIdRef.current = null;
    outputDirRef.current = null;
    setActiveRunHex(null);
    setPhase("input");
    setQa([]);
    setDraft("");
    setSending(false);
  };

  const closeEventSource = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  useEffect(() => () => closeEventSource(), []);

  // 进入页面时查询当前用户（用户层隔离：产物目录按用户分区）
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/agent/me`)
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled && data?.username) setCurrentUser(data.username);
      })
      .catch(() => {
        // 拿不到用户名（未登录/后端不可达）时回退空串，产物进默认用户目录
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 进入页面时拉一次历史话题列表
  useEffect(() => {
    void fetchRuns();
  }, []);

  // 完成或失败：关 SSE，拉产物列表 + 运行日志 + 上报历史话题（只触发一次）
  useEffect(() => {
    if (runState.done || runState.error) {
      doneRef.current = true;
      closeEventSource();
      setGenerating(false);
      fetch(`${API_BASE_URL}/api/agent/outputs`)
        .then((response) => response.json())
        .then((data) => setOutputs(data))
        .catch(() => setOutputs(null));
      if (sessionIdRef.current) {
        fetch(`${API_BASE_URL}/api/agent/logs?session_id=${encodeURIComponent(sessionIdRef.current)}`)
          .then((response) => response.json())
          .then((data) => data.exists ? setRunLog(data) : setRunLog(null))
          .catch(() => setRunLog(null));
      }
      // 历史话题：把本次运行 upsert 到 runs 索引（幂等，只报一次）——覆盖开始时的 generating 记录
      if (!runPostedRef.current && outputDirRef.current) {
        runPostedRef.current = true;
        reportRun(
          hexOfDir(outputDirRef.current),
          runState.generatedTitle || deriveTempTitle(),
          runState.error ? ("error" as const) : ("done" as const),
        );
      }
    }
  }, [runState.done, runState.error]);

  // 追问阶段：每轮 agent 问题流完（session.idle）后，把本轮文本提交为一条追问记录，
  // 并清掉 pending（保留 turnEnded，让 composer 保持可用）。〔option〕 段单独存为可点选项。
  useEffect(() => {
    if (mode !== "elicit" || phase !== "brainstorm" || !runState.brainstormTurnEnded) return;
    const text = runState.brainstormPendingText;
    if (!text.trim()) return;
    const question = stripBrainstormMarkers(text);
    const options = extractBrainstormOptions(text);
    setQa((current) => {
      const last = current[current.length - 1];
      // 幂等：问题相同则仅补齐选项（防流式重复提交丢选项）
      if (last && last.question === question) {
        if (JSON.stringify(last.options ?? []) === JSON.stringify(options)) return current;
        return [...current.slice(0, -1), { ...last, options }];
      }
      return [...current, { question: question || "（Agent 提出的问题）", answer: "", options }];
    });
    setRunState((s) => commitBrainstormTurn(s));
  }, [mode, phase, runState.brainstormTurnEnded, runState.brainstormPendingText]);

  // 导入对话框：Esc 关闭
  useEffect(() => {
    if (!importDialogOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setImportDialogOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [importDialogOpen]);

  /** 统一入口：elicit → 开始追问（建会话进入 brainstorm）；video → 六步视频生成；solve → 直接开始生成。 */
  const startGeneration = async () => {
    if (generating) return;
    if (mode === "elicit") {
      if (!requirement.trim()) {
        setError("请先填写需求描述（一段话或 Markdown 均可，越具体越好）。");
        return;
      }
      await startElicitBrainstorm();
    } else if (mode === "video") {
      if (!requirement.trim()) {
        setError("请先填写需求描述（一段话或 Markdown 均可，越具体越好）。");
        return;
      }
      await startVideoGeneration();
    } else {
      await startSolveGeneration();
    }
  };

  /** 配置 provider：用本机保存的模型设置（/settings 页编辑）下发后端，后端回落环境变量。 */
  const configureProvider = async (): Promise<boolean> => {
    const { ok, message } = await saveProviderToBackend(loadSavedProvider());
    if (!ok) {
      setError(
        message.startsWith("无法连接") ? message : "模型未配置：请到「设置」页填写 Anthropic API Key。",
      );
      return false;
    }
    return true;
  };

  /** 建 opencode 会话并发送首条 prompt，成功后返回会话数据；失败已 setError。 */
  const openSession = async (prompt: string, outputDir?: string) => {
    const dir =
      outputDir ??
      `frontend/src/agent-output/${currentUser ? `${currentUser}/` : ""}${generateHexId()}`;
    const hexId = dir.split("/").pop() ?? generateHexId();
    outputDirRef.current = dir;
    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, hex_id: hexId }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(`发起生成失败：${data.detail ?? response.statusText}`);
        return null;
      }
      sessionIdRef.current = data.session_id;
      return data;
    } catch (err) {
      setError(`无法连接后端（${API_BASE_URL}）：${String(err)}`);
      return null;
    }
  };

  /** 订阅后端转发的 SSE 事件流（追问多轮间保持同一连接，不重建）。 */
  const subscribeSse = () => {
    const source = new EventSource(`${API_BASE_URL}/api/agent/events`);
    eventSourceRef.current = source;
    source.onmessage = (event) => {
      setRawEvents((prev) => [...prev.slice(-39), event.data]);
      const parsed = parseSseData(event.data);
      if (parsed) {
        setRunState((prev) => reduceAgentEvent(prev, parsed, sessionIdRef.current ?? undefined));
      }
    };
    source.onerror = () => {
      // 连接彻底断开（非重连中）且任务未完成：明确提示，避免静默卡住。
      if (source.readyState === EventSource.CLOSED && !doneRef.current) {
        setError("与 Agent 的连接已断开，请重新生成。");
        setGenerating(false);
        closeEventSource();
      }
    };
  };

  /** 教研提需：开始追问。建会话 + 进 brainstorm，Agent 逐轮问细节。 */
  const startElicitBrainstorm = async () => {
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    doneRef.current = false;
    setGenerating(true);
    setRunState({
      ...createInitialState("elicit"),
      flow: [{ kind: "agent", text: "正在建立与 Agent 的连接…", ts: Date.now() }],
    });

    const ok = await configureProvider();
    if (!ok) {
      setGenerating(false);
      setRunState(createInitialState("elicit"));
      doneRef.current = false;
      return;
    }

    // 先确定本次请求专属隔离目录，再构建追问 prompt（Agent 需要知道最终写入位置）
    const outputDir = `frontend/src/agent-output/${currentUser ? `${currentUser}/` : ""}${generateHexId()}`;
    const prompt = buildBrainstormInitPrompt(requirement.trim(), outputDir);
    const sessionData = await openSession(prompt, outputDir);
    if (!sessionData) {
      setGenerating(false);
      setRunState(createInitialState("elicit"));
      doneRef.current = false;
      return;
    }

    // 进入追问阶段：session.idle 变为"本轮结束"（agent 问完一个问题在等回答）
    setActiveRunHex(hexOfDir(outputDir));
    // 首次提出需求 → 立刻在左侧新建话题（临时标题用需求开头，LLM 短名完成后覆盖）
    reportRun(hexOfDir(outputDir), deriveTempTitle(), "generating");
    setPhase("brainstorm");
    setRunState((s) => activateBrainstorm(s));
    subscribeSse();
  };

  /** 习题求解：直接开始生成（AI 自己解题并通过判题，再交互呈现）。 */
  const startSolveGeneration = async () => {
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    doneRef.current = false;
    setGenerating(true);
    setRunState({
      ...createInitialState("solve"),
      flow: [{ kind: "agent", text: "正在建立与 Agent 的连接…", ts: Date.now() }],
    });

    const ok = await configureProvider();
    if (!ok) {
      setGenerating(false);
      setRunState(createInitialState("solve"));
      doneRef.current = false;
      return;
    }

    // 先确定本次请求专属隔离目录，再构建 prompt（Agent 需要知道最终写入位置）
    const outputDir = `frontend/src/agent-output/${currentUser ? `${currentUser}/` : ""}${generateHexId()}`;
    const prompt = buildAgentPrompt({
      mode: "solve",
      lessonTitle: solveTarget?.title ?? "习题",
      description: "",
      problemTitle: solveTarget?.title ?? "习题",
      problem: solveTarget?.problem,
      outputDir,
    });
    const sessionData = await openSession(prompt, outputDir);
    if (!sessionData) {
      setGenerating(false);
      setRunState(createInitialState("solve"));
      doneRef.current = false;
      return;
    }
    setActiveRunHex(hexOfDir(outputDir));
    // 开始生成 → 立刻在左侧新建话题（临时标题用例题/导入题名，LLM 短名完成后覆盖）
    reportRun(hexOfDir(outputDir), solveTarget?.title ?? deriveTempTitle(), "generating");
    subscribeSse();
  };

  /** 视频生成：直接开始生成（algorithm-manim-builder 六步：追问 → 设计文档 → 骨架匹配 → 场景生产 → 渲染 → 自验）。 */
  const startVideoGeneration = async () => {
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    doneRef.current = false;
    setGenerating(true);
    setRunState({
      ...createInitialState("video"),
      flow: [{ kind: "agent", text: "正在建立与 Agent 的连接…", ts: Date.now() }],
    });

    const ok = await configureProvider();
    if (!ok) {
      setGenerating(false);
      setRunState(createInitialState("video"));
      doneRef.current = false;
      return;
    }

    // 先确定本次请求专属隔离目录，再构建 prompt（Agent 需要知道最终写入位置）
    const outputDir = `frontend/src/agent-output/${currentUser ? `${currentUser}/` : ""}${generateHexId()}`;
    const prompt = buildVideoPrompt({
      mode: "video",
      lessonTitle: requirementTitle(),
      description: requirement.trim(),
      outputDir,
    });
    const sessionData = await openSession(prompt, outputDir);
    if (!sessionData) {
      setGenerating(false);
      setRunState(createInitialState("video"));
      doneRef.current = false;
      return;
    }
    setActiveRunHex(hexOfDir(outputDir));
    // 开始生成 → 立刻在左侧新建话题（临时标题用需求开头，LLM 短名完成后覆盖）
    reportRun(hexOfDir(outputDir), deriveTempTitle(), "generating");
    subscribeSse();
  };

  /** 追问阶段：老师回答 Agent 的追问（每轮一次 prompt_async，同一会话延续上下文）。
   *  text 缺省取底部输入框草稿；点选项按钮时直接传选项文本。 */
  const sendBrainstormAnswer = async (answerText?: string) => {
    const text = (answerText ?? draft).trim();
    if (!text || sending || !sessionIdRef.current || !runState.brainstormTurnEnded) return;
    setSending(true);
    // 把回答记到最近一轮追问上（若 Agent 还没问就补答，挂到占位问题）
    setQa((current) => {
      const copy = [...current];
      const last = copy[copy.length - 1];
      if (last && !last.answer) {
        copy[copy.length - 1] = { ...last, answer: text };
      } else {
        copy.push({ question: "（老师补充说明）", answer: text });
      }
      return copy;
    });
    setDraft("");
    setRunState((s) => resetBrainstormTurn(s));
    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/session/${sessionIdRef.current}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: buildBrainstormAnswerPrompt(text) }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(`发送回答失败：${data?.detail ?? response.statusText}`);
      }
    } catch (err) {
      setError(`发送回答失败：${String(err)}`);
    } finally {
      setSending(false);
    }
  };

  /** 点选项按钮：直接把该选项作为老师的回答发送（免去复制粘贴）。 */
  const pickBrainstormOption = (option: string) => {
    void sendBrainstormAnswer(option);
  };

  /** 追问收敛后：整合需求 + 全部追问记录，进入五步生成（复用同一会话）。 */
  const startGenerateFromBrainstorm = async () => {
    if (sending || !runState.brainstormTurnEnded || !sessionIdRef.current || qa.length === 0) return;
    setSending(true);
    setPhase("generate");
    setRunState((s) => endBrainstorm(s));
    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/session/${sessionIdRef.current}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: buildBrainstormGeneratePrompt({
            requirement: requirement.trim(),
            qa,
            lessonTitle: requirementTitle(),
            outputDir: outputDirRef.current ?? "frontend/src/agent-output/",
          }),
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(`开始生成失败：${data?.detail ?? response.statusText}`);
      }
    } catch (err) {
      setError(`开始生成失败：${String(err)}`);
    } finally {
      setSending(false);
    }
  };

  const contractJson = useMemo(() => {
    const events = runState.steps
      .map((key) => ({ step: key, status: runState.statuses[key] ?? "pending", summary: runState.summaries[key] ?? "" }))
      .filter((item) => item.status !== "pending" || item.summary);
    return JSON.stringify(events, null, 2);
  }, [runState.steps, runState.statuses, runState.summaries]);

  /** 导入对话框：Markdown 实时解析预览（失败则整段当题目描述用）。 */
  const importPreview = useMemo(() => parseProblemMarkdown(importedMarkdown), [importedMarkdown]);
  const importReady = (importedMarkdown.trim().length ?? 0) >= 20;

  const confirmImport = () => {
    const parsed = importPreview;
    if (!parsed) return;
    const firstLine = importedMarkdown
      .split(/\r?\n/)
      .find((line) => line.trim().startsWith("#"))?.replace(/^#+\s*/, "")
      .trim();
    setImportedProblem({ title: firstLine || "导入题目", problem: parsed });
    setImportDialogOpen(false);
    resetRun("solve");
  };

  return (
    <section className="generate-page" aria-label="动画生成控制台">
      <header className="generate-head">
        <div>
          <p className="eyebrow">提需工具 · 真实 Agent 生成</p>
          <h2>动画生成控制台</h2>
          <p>
            选择一个课时，点击"开始生成"，OpenCode Agent 会按 Skill 五步流程逐步执行，并把步骤摘要与执行细节实时回传。
          </p>
        </div>
      </header>

      <div className="generate-grid">
        <aside className="generate-side" aria-label="生成设置">
          {/* 上段：助手选择（Cherry Studio：切换"助手"） */}
          <div className="generate-side-title">
            <Bot size={18} />
            <strong>助手选择</strong>
          </div>
          <div className="generate-assistant-seg" role="tablist" aria-label="生成模式">
            {AGENT_MODES.map((item) => (
              <button
                type="button"
                role="tab"
                aria-selected={mode === item.key}
                className={`generate-assistant-seg-btn ${mode === item.key ? "selected" : ""}`}
                key={item.key}
                onClick={() => {
                  if (mode === item.key) return;
                  setMode(item.key);
                  resetRun(item.key);
                  void fetchRuns();
                }}
              >
                {item.key === "elicit" ? <Sparkles size={14} /> : item.key === "video" ? <Video size={14} /> : <FileText size={14} />}
                {item.label}
              </button>
            ))}
          </div>

          {/* 下段：历史话题（Cherry Studio：选择"话题"） */}
          <div className="generate-topic-head">
            <strong>历史话题</strong>
            <button
              type="button"
              className="generate-topic-new"
              onClick={() => {
                resetRun();
                setActiveRunHex(null);
              }}
              title="新建一个话题（回到输入阶段）"
            >
              <Play size={13} />
              新建
            </button>
          </div>
          <div className="generate-topic-list" aria-label="历史话题">
            {runs === null ? (
              <p className="generate-topic-empty">加载中…</p>
            ) : runs.length === 0 ? (
              <p className="generate-topic-empty">还没有生成记录。选一个助手，在下方输入需求开始。</p>
            ) : (
              runs.map((run) => {
                const active = activeRunHex === run.hex_id;
                const clickable = run.files.length > 0 && run.status === "done";
                return (
                  <button
                    type="button"
                    key={run.hex_id}
                    className={`generate-topic-item ${active ? "active" : ""} ${clickable ? "" : "locked"}`}
                    title={
                      clickable
                        ? run.mode === "video"
                          ? "打开这支视频"
                          : "打开这个互动实验"
                        : run.status === "error"
                          ? "本次生成失败"
                          : run.status === "generating"
                            ? "生成中"
                            : "还没有可用产物"
                    }
                    onClick={() => {
                      if (!clickable) return;
                      setActiveRunHex(run.hex_id);
                      if (run.mode === "video") {
                        navigate(`/interactive/agent-output?hex=${encodeURIComponent(run.hex_id)}`);
                      } else {
                        navigate(`/interactive/agent-output?file=${encodeURIComponent(run.files[0])}`);
                      }
                    }}
                  >
                    <span className="generate-topic-item-title">
                      <span
                        className={`generate-topic-status ${run.status}`}
                        aria-hidden="true"
                      />
                      <span className="generate-topic-name">{run.title}</span>
                    </span>
                    <span className="generate-topic-meta">
                      <span className={`generate-topic-mode ${run.mode}`}>
                        {run.mode === "video" ? "视频" : run.mode === "solve" ? "求解" : "提需"}
                      </span>
                      <span className="generate-topic-time">{runTimeLabel(run.created_at)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <div className="generate-right">
          <div className="generate-run" aria-label="Agent 执行面板">
          <div className="generate-agent-head">
            <div className="generate-agent-title">
              <Sparkles size={18} />
              <strong>Agent 执行面板</strong>
              <span className="generate-agent-status">
                {runState.error ? (
                  <span className="failed">生成失败</span>
                ) : finished ? (
                  <span className="done">生成完成</span>
                ) : mode === "elicit" && phase === "brainstorm" ? (
                  <span className="running">追问中</span>
                ) : generating ? (
                  <span className="running">执行中</span>
                ) : (
                  <span className="idle">待开始</span>
                )}
              </span>
            </div>
          </div>

          {/* 输入阶段起点面（"新建话题"后的第一步） */}
          {showInputPane && (
            mode === "elicit" ? (
              <div className="generate-input-pane elicit">
                <div className="generate-input-pane-icon">
                  <Sparkles size={20} />
                </div>
                <h3>教研提需</h3>
                <p>
                  在下方输入框用一段话（或 Markdown）描述你想做的互动课时，可以很模糊。点「开始追问」后，
                  Agent 会逐轮追问教学目标、孩子怎么操作、反馈方式等细节，问清楚后再自动生成。
                </p>
                <p className="generate-input-pane-hint">想从已有课程入手？点左侧历史话题直接打开之前生成的作品。</p>
              </div>
            ) : mode === "video" ? (
              <div className="generate-input-pane video">
                <div className="generate-input-pane-icon">
                  <Video size={20} />
                </div>
                <h3>视频生成</h3>
                <p>
                  在下方输入框用一段话（或 Markdown）描述你想做的算法教学视频，可以很模糊。点「开始生成」后，
                  Agent 会按六步流程（追问 → 设计文档 → 骨架匹配 → 场景生产 → 渲染 480p15 → 自验）自动完成。
                </p>
                <p className="generate-input-pane-hint">渲染约需数分钟，请耐心等待；成片会写入专属产物目录，可在产物页播放。</p>
              </div>
            ) : (
              <div className="generate-input-pane solve">
                <div className="generate-input-pane-icon">
                  <FileText size={20} />
                </div>
                <h3>习题求解</h3>
                <p>选一道例题（或导入自己的 Markdown 题目），AI 自己解题并通过判题，再把思路做成互动实验。</p>
                <div className="generate-lesson-list">
                  {EXAMPLE_PROBLEMS.map((problem) => (
                    <label
                      className={`generate-lesson-card ${!importedProblem && selectedProblemId === problem.id ? "selected" : ""}`}
                      key={problem.id}
                    >
                      <input
                        type="radio"
                        name="example"
                        value={problem.id}
                        checked={!importedProblem && selectedProblemId === problem.id}
                        onChange={() => {
                          setSelectedProblemId(problem.id);
                          setImportedProblem(null);
                          resetRun("solve");
                        }}
                      />
                      <span className="generate-lesson-card-title">
                        <strong>{problem.title}</strong>
                        <small>{problem.rendererHint}</small>
                      </span>
                      <span className="generate-lesson-badge ready">{problem.difficulty}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="generate-import-btn generate-import-open"
                  onClick={() => setImportDialogOpen(true)}
                >
                  <FileText size={14} />
                  导入 Markdown 题目
                </button>
                {importedProblem && (
                  <div className="generate-imported-card">
                    <div className="generate-imported-card-title">
                      <CheckCircle2 size={14} />
                      <strong>{importedProblem.title}</strong>
                    </div>
                    <span className="generate-imported-badge">已导入</span>
                    <button
                      type="button"
                      className="generate-imported-remove"
                      onClick={() => {
                        setImportedProblem(null);
                        setImportedMarkdown("");
                        resetRun("solve");
                      }}
                    >
                      <X size={13} />
                      移除
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {/* 需求描述卡（追问/生成阶段可见，可折叠回看） */}
          {(mode === "elicit" || mode === "video") &&
            (mode === "video" ? generating || runState.steps.length > 0 : phase !== "input") && (
            <details className="requirement-card" open>
              <summary>
                <strong>需求描述</strong>
                <span>{requirementTitle()}</span>
              </summary>
              <div className="requirement-card-body">
                <MarkdownText>{requirement.trim()}</MarkdownText>
              </div>
            </details>
          )}

          {/* 思路追问（brainstorm）：对话流显示在运行区，输入框在底部 composer */}
          {mode === "elicit" && phase === "brainstorm" && (
            <section className="brainstorm" aria-label="思路追问">
              <div className="brainstorm-head">
                <strong>
                  <MessageSquare size={16} />
                  思路追问
                </strong>
                <span className="brainstorm-phase-badge">追问中 · 已问 {qa.length} 轮</span>
              </div>
              <div className="brainstorm-chat">
                {qaBubbles.map((bubble, index) => (
                  <div className={`brainstorm-msg ${bubble.role}`} key={index}>
                    <div className="bubble">
                      <MarkdownText className="markdown-text bubble-markdown">{bubble.text}</MarkdownText>
                      {bubble.role === "agent" && bubble.options && bubble.options.length > 0 && (
                        <div className="brainstorm-options">
                          {bubble.options.map((option) => {
                            const disabled = sending || !runState.brainstormTurnEnded || !!bubble.answer;
                            return (
                              <button
                                type="button"
                                key={option}
                                className="brainstorm-option"
                                disabled={disabled}
                                title={disabled ? "已回答或 Agent 提问中" : "点一下即发送该选项"}
                                onClick={() => pickBrainstormOption(option)}
                              >
                                {option}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {pendingBubble && (
                  <div className="brainstorm-msg agent">
                    <div className="bubble">
                      <MarkdownText className="markdown-text bubble-markdown">{pendingBubble}</MarkdownText>
                      {pendingOptions.length > 0 && (
                        <div className="brainstorm-options">
                          {pendingOptions.map((option) => (
                            <button type="button" key={option} className="brainstorm-option" disabled title="Agent 提问中，稍后可点击">
                              {option}
                            </button>
                          ))}
                        </div>
                      )}
                      <span className="brainstorm-cursor" aria-hidden="true" />
                    </div>
                  </div>
                )}
                {runState.brainstormTurnEnded && qa.length > 0 && (
                  <p className="brainstorm-wait-hint">
                    {qa[qa.length - 1].options?.length && !qa[qa.length - 1].answer
                      ? "点上方选项按钮直接选择，或在下方输入框手动输入回答；也可点「开始生成」结束追问。"
                      : "Agent 在等你的回答——在下方输入框回答后发送，或点「开始生成」结束追问直接生成。"}
                  </p>
                )}
              </div>
            </section>
          )}

          {showRunView && (
            <>
          <ol className="generate-step-list">
            {runState.steps.length === 0 && !runState.error ? (
              <li className="generate-step-card pending generate-step-waiting">
                <div className="generate-step-head">
                  <span className="generate-step-index">
                    <Loader2 className="spin" size={14} />
                  </span>
                  <strong>
                    {generating
                      ? "等待 Agent 输出首个阶段…"
                      : "点击「开始生成」，Agent 会按阶段逐步显示（运行到哪一步显示哪一步）"}
                  </strong>
                </div>
                <p className="generate-step-summary">
                  {generating ? "正在建立连接并启动 Agent，请稍候…" : "阶段进度、思考摘要与工具调用会实时呈现在这里。"}
                </p>
              </li>
            ) : (
              runState.steps.map((key, index) => {
                const status = runState.statuses[key] ?? "pending";
                const summary =
                  status === "done"
                    ? runState.summaries[key] || "已完成。"
                    : status === "running"
                      ? runState.runningSummary || STEP_RUNNING_HINT[key] || "Agent 正在执行…"
                      : "等待本步开始…";
                return (
                  <li
                    className={`generate-step-card ${status}`}
                    key={key}
                    aria-current={status === "running" ? "step" : undefined}
                  >
                    <div className="generate-step-head">
                      <span className="generate-step-index">{index + 1}</span>
                      <strong>{STEP_TITLES[key] ?? key}</strong>
                      <span className="generate-step-status">
                        {status === "done" ? (
                          <CheckCircle2 size={18} />
                        ) : status === "running" ? (
                          <Loader2 className="spin" size={18} />
                        ) : (
                          <CircleDashed size={18} />
                        )}
                      </span>
                    </div>
                    <p className="generate-step-summary">
                      {summary}
                      {status === "running" && <span className="generate-cursor" aria-hidden="true" />}
                    </p>
                  </li>
                );
              })
            )}
          </ol>

          <AgentToolFlow items={runState.flow} />

          {runState.fullText && (
            <details className="generate-contract">
              <summary>
                <ChevronDown size={16} />
                查看 Agent 原文输出（{runState.fullText.length} 字符）
              </summary>
              <pre className="generate-contract-json">{runState.fullText}</pre>
            </details>
          )}

          {outputs && outputs.files.length > 0 && (
            <div className="generate-outputs" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>{mode === "video" ? "视频产物已生成" : "Agent 产物已生成"}</strong>
                <span>
                  {(mode === "video" ? thisRunFiles.slice(0, 8) : outputs.files.slice(0, 8)).map((file) => (
                    <span className="generate-output-file" key={file}>
                      {file.replace(/^.*\//, "")}
                    </span>
                  ))}
                  {outputs.files.length > 8 && <span className="generate-output-file">…</span>}
                </span>
                <span>
                  {mode === "video" ? (
                    <>
                      已写入 <code>{outputs.dir}</code>。可在产物页播放 480p15 成片、查看设计文档与场景源码；审片交接由人工完成。
                    </>
                  ) : (
                    <>
                      已写入 <code>{outputs.dir}</code>。可直接进入产物页交互体验，或在 SpecLab 校验，或注册进 specRegistry 接入课时。
                    </>
                  )}
                </span>
              </div>
              <div className="generate-output-actions">
                {mode === "video" ? (
                  <Link
                    className="generate-output-link"
                    to={`/interactive/agent-output?hex=${encodeURIComponent(outputDirRef.current ? hexOfDir(outputDirRef.current) : "")}`}
                  >
                    <Video size={16} />
                    进入产物页看视频
                  </Link>
                ) : (
                  <>
                    <Link
                      className="generate-output-link"
                      to={`/interactive/agent-output?file=${encodeURIComponent(thisRunFiles[0] ?? outputs.files[0])}`}
                    >
                      <Play size={16} />
                      进入产物交互页
                    </Link>
                    <Link className="generate-output-link" to="/interactive/spec-lab">
                      <FlaskConical size={16} />
                      在 SpecLab 校验
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}

          {(finished || runState.error) && (
            <div className="generate-finish" role="status">
              {runState.error ? <CircleDashed size={20} /> : <CheckCircle2 size={20} />}
              <div>
                <strong>{runState.error ? "生成失败" : "生成完成！"}</strong>
                <span>
                  {runState.error
                    ? runState.error
                    : mode === "video"
                      ? "Agent 已按六步流程产出视频到 agent-output/ 目录，含 480p15 成片、设计文档与场景源码。"
                      : "Agent 已按 Skill 五步流程产出 spec 到 agent-output/ 目录，视频可作为互动兜底。"}
                </span>
              </div>
              <button type="button" onClick={() => resetRun()}>
                <RotateCcw size={18} />
                重新生成
              </button>
            </div>
          )}

          {runLog && runLog.entries.length > 0 && (
            <details className="generate-contract generate-runlog">
              <summary>
                <ChevronDown size={16} />
                运行日志（{runLog.entries.length} 行 · 排查熄火/报错）
              </summary>
              <pre className="generate-contract-json generate-runlog-body">{runLog.entries.join("\n")}</pre>
            </details>
          )}

          <details className="generate-contract">
            <summary>
              <ChevronDown size={16} />
              查看 Agent 事件契约（与 Skill 对接格式一致）
            </summary>
            <pre className="generate-contract-json">
              {rawEvents.length > 0 ? rawEvents[rawEvents.length - 1] : "// 点击\"开始生成\"后，这里会流出 { step, status, summary } 事件"}
            </pre>
            <pre className="generate-contract-json">{contractJson || "// 阶段标记解析结果"}</pre>
          </details>
            </>
          )}

          {(mode === "elicit" || mode === "video") && phase === "input" && (
            <ol className="generate-step-list">
              <li className="generate-step-card pending generate-step-waiting">
                <div className="generate-step-head">
                  <span className="generate-step-index">
                    {mode === "video" ? <Video size={14} /> : <MessageSquare size={14} />}
                  </span>
                  <strong>
                    {mode === "video"
                      ? "在下方输入框填写需求 → 点「开始生成」"
                      : "在下方输入框填写需求 → 点「开始追问」"}
                  </strong>
                </div>
                <p className="generate-step-summary">
                  {mode === "video"
                    ? "Agent 会按六步流程自动制作：追问 → 设计文档 → 骨架匹配 → 场景生产 → 渲染 480p15 → 自验。"
                    : "Agent 会先逐轮追问教学需求（一次一个问题），确认后再按五步流程自动生成互动实验。"}
                </p>
              </li>
            </ol>
          )}
          </div>

          {/* 底部 composer：输入 + 主操作（Cherry Studio 风格，固定在右列底部） */}
          <div className="generate-composer" aria-label="输入与操作">
            {(mode === "elicit" || mode === "video") && phase === "input" && (
              <div className="generate-composer-templates">
                <span>从模板开始：</span>
                {(mode === "video" ? VIDEO_REQUIREMENT_TEMPLATES : REQUIREMENT_TEMPLATES).map((template) => (
                  <button
                    type="button"
                    className="requirement-template-chip"
                    key={template.id}
                    onClick={() => setRequirement(template.text)}
                  >
                    {template.title}
                  </button>
                ))}
              </div>
            )}
            <div className="generate-composer-row">
              <textarea
                className="generate-composer-input"
                value={composerValue}
                onChange={(event) => setComposerValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if ((mode === "elicit" || mode === "video") && phase === "input") {
                      void startGeneration();
                    } else if (mode === "elicit" && phase === "brainstorm" && runState.brainstormTurnEnded) {
                      void sendBrainstormAnswer();
                    }
                  }
                }}
                placeholder={composerPlaceholder}
                disabled={composerDisabled}
                rows={1}
              />
              <div className="generate-composer-actions">
                {mode === "elicit" && phase === "input" && (
                  <button
                    type="button"
                    className="generate-composer-primary"
                    onClick={startGeneration}
                    disabled={generating || !requirement.trim()}
                  >
                    {generating ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
                    {generating ? "处理中…" : "开始追问"}
                  </button>
                )}
                {mode === "elicit" && phase === "brainstorm" && (
                  <>
                    <button
                      type="button"
                      className="generate-composer-ghost"
                      onClick={startGenerateFromBrainstorm}
                      disabled={!runState.brainstormTurnEnded || qa.length === 0 || sending}
                    >
                      <Play size={16} />
                      开始生成
                    </button>
                    <button
                      type="button"
                      className="generate-composer-primary"
                      onClick={() => sendBrainstormAnswer()}
                      disabled={!draft.trim() || !runState.brainstormTurnEnded || sending}
                    >
                      <Send size={16} />
                      发送
                    </button>
                  </>
                )}
                {mode === "elicit" && phase === "generate" && (
                  <button type="button" className="generate-composer-primary" disabled>
                    <Loader2 className="spin" size={16} />
                    生成中…
                  </button>
                )}
                {mode === "video" && (
                  <button
                    type="button"
                    className="generate-composer-primary"
                    onClick={startGeneration}
                    disabled={generating || !requirement.trim()}
                  >
                    {generating ? <Loader2 className="spin" size={16} /> : <Video size={16} />}
                    {generating ? "处理中…" : "开始生成"}
                  </button>
                )}
                {mode === "solve" && (
                  <button
                    type="button"
                    className="generate-composer-primary"
                    onClick={startGeneration}
                    disabled={generating || !solveTarget}
                  >
                    {generating ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
                    {generating ? "处理中…" : "开始生成"}
                  </button>
                )}
              </div>
            </div>
            <div className="generate-composer-meta">
              <span className="generate-composer-meta-target">
                {mode === "elicit" || mode === "video" ? (
                  <>
                    目标课时：<strong>{requirementTitle()}</strong>
                  </>
                ) : solveTarget ? (
                  <>
                    求解题目：<strong>{solveTarget.title}</strong>
                  </>
                ) : (
                  "请选择一道例题，或导入 Markdown 题目。"
                )}
              </span>
              {mode === "elicit" && phase === "brainstorm" && (
                <span className="generate-composer-meta-hint">
                  已问 {qa.length} 轮 · Enter 发送，Shift+Enter 换行
                </span>
              )}
              {error && (
                <span className="generate-composer-meta-error" role="alert">
                  {error}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {importDialogOpen && (
        <div
          className="import-dialog-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setImportDialogOpen(false);
          }}
        >
          <div className="import-dialog" role="dialog" aria-modal="true" aria-label="导入 Markdown 题目">
            <div className="import-dialog-header">
              <strong>
                <FileText size={16} />
                导入 Markdown 题目
              </strong>
              <button
                type="button"
                className="import-dialog-close"
                onClick={() => setImportDialogOpen(false)}
                aria-label="关闭"
              >
                <X size={18} />
              </button>
            </div>
            <div className="import-dialog-body">
              <div className="import-dialog-pane import-dialog-editor">
                <span className="import-dialog-pane-label">Markdown 题目</span>
                <textarea
                  className="import-dialog-textarea"
                  value={importedMarkdown}
                  onChange={(event) => setImportedMarkdown(event.target.value)}
                  placeholder={"## 题目描述\n…\n\n## 输入格式\n…\n\n## 输出格式\n…\n\n## 样例输入\n```\n…\n```\n\n## 样例输出\n```\n…\n```"}
                  spellCheck={false}
                />
              </div>
              <div className="import-dialog-pane import-dialog-preview">
                <span className="import-dialog-pane-label">解析预览</span>
                {!importedMarkdown.trim() ? (
                  <p className="import-dialog-preview-empty">粘贴题目后这里会实时显示解析结果。</p>
                ) : importPreview ? (
                  <div className="import-preview-content">
                    {importPreview.statement && (
                      <section>
                        <h4>题目描述</h4>
                        <p>{importPreview.statement}</p>
                      </section>
                    )}
                    {importPreview.inputFormat && (
                      <section>
                        <h4>输入格式</h4>
                        <p>{importPreview.inputFormat}</p>
                      </section>
                    )}
                    {importPreview.outputFormat && (
                      <section>
                        <h4>输出格式</h4>
                        <p>{importPreview.outputFormat}</p>
                      </section>
                    )}
                    {importPreview.samples.length > 0 && (
                      <section>
                        <h4>样例</h4>
                        {importPreview.samples.map((sample, index) => (
                          <div className="import-preview-sample" key={index}>
                            <div>
                              <span>输入 {index + 1}</span>
                              <pre>{sample.input}</pre>
                            </div>
                            <div>
                              <span>输出 {index + 1}</span>
                              <pre>{sample.output}</pre>
                            </div>
                          </div>
                        ))}
                      </section>
                    )}
                    {importPreview.constraints && (
                      <section>
                        <h4>数据范围</h4>
                        <p>{importPreview.constraints}</p>
                      </section>
                    )}
                  </div>
                ) : (
                  <p className="import-dialog-preview-error">
                    内容太短，无法解析。请粘贴完整的 Markdown 题目（≥20 字符）。
                  </p>
                )}
              </div>
            </div>
            <div className="import-dialog-footer">
              <span className="import-dialog-count">{importedMarkdown.length} 字符</span>
              <div className="import-dialog-actions">
                <button
                  type="button"
                  className="import-dialog-cancel"
                  onClick={() => setImportDialogOpen(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="import-dialog-confirm"
                  onClick={confirmImport}
                  disabled={!importReady || !importPreview}
                >
                  确认使用此题目
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
