import {
  Bot,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AgentToolFlow from "./AgentToolFlow";
import { buildAgentPrompt, type AgentMode, type ProblemStatement } from "./agentPrompt";
import { EXAMPLE_PROBLEMS, type ExampleProblem } from "./exampleProblems";
import { parseProblemMarkdown } from "./parseProblemMarkdown";
import {
  createInitialState,
  parseSseData,
  reduceAgentEvent,
  type AgentRunState,
} from "./agentEventMapping";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

// 模型设置的本地持久化（存本机浏览器 localStorage，下次打开自动填充）。
// API Key 属敏感信息，仅保存在本机浏览器，不会上传到任何第三方。
const PROVIDER_STORAGE_KEY = "agent.provider.settings";

/** 生成一个 16 进制隔离目录 ID（本次请求专属）。 */
function generateHexId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

type SavedProvider = { apiKey?: string; baseUrl?: string; model?: string };

function loadSavedProvider(): SavedProvider {
  try {
    const raw = localStorage.getItem(PROVIDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as SavedProvider) : {};
  } catch {
    return {};
  }
}

function persistProviderSetting(field: keyof SavedProvider, value: string): void {
  try {
    localStorage.setItem(
      PROVIDER_STORAGE_KEY,
      JSON.stringify({ ...loadSavedProvider(), [field]: value }),
    );
  } catch {
    // localStorage 不可用（隐私模式 / 禁用存储）时静默降级为仅本次会话有效
  }
}

const AGENT_MODES: { key: AgentMode; label: string; hint: string }[] = [
  { key: "elicit", label: "教研提需", hint: "追问教研老师，按五步流程生产互动" },
  { key: "solve", label: "习题求解", hint: "AI 自己解题并通过判题，再交互呈现" },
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
};

const LESSON_OPTIONS = [
  {
    id: "bubble-sort",
    title: "冒泡排序",
    ready: true,
    summary: "已接入视频 + V2 互动",
    description: "让孩子拖拽相邻数比较交换，亲眼看到冒泡过程",
  },
  {
    id: "selection-sort",
    title: "选择排序",
    ready: true,
    summary: "已接入互动",
    description: "每轮找最小数放到前面，体会选择排序",
  },
  {
    id: "insertion-sort",
    title: "插入排序",
    ready: false,
    summary: "待生成（真实 Agent）",
    description: "像插扑克牌一样把每个数插入已排序区，体会插入排序",
  },
  {
    id: "merge-sort",
    title: "归并排序",
    ready: false,
    summary: "待生成（真实 Agent）",
    description: "把序列拆到最小再两两合并，体会分治与归并",
  },
];

export default function GenerateAgentPage() {
  const [mode, setMode] = useState<AgentMode>("elicit");
  const [selectedLesson, setSelectedLesson] = useState("insertion-sort");
  // solve 模式：选中例题 / Markdown 导入
  const [selectedProblemId, setSelectedProblemId] = useState(EXAMPLE_PROBLEMS[0]?.id ?? "");
  const [importedMarkdown, setImportedMarkdown] = useState("");
  const [importedProblem, setImportedProblem] = useState<{ title: string; problem: ProblemStatement } | null>(null);
  const [runState, setRunState] = useState<AgentRunState>(() => createInitialState("elicit"));
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<{ dir: string; files: string[] } | null>(null);
  const [runLog, setRunLog] = useState<{ session_id: string; entries: string[]; exists: boolean } | null>(null);
  const [rawEvents, setRawEvents] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 从 localStorage 恢复上次填写的模型设置，免去每次手动重填
  const [apiKey, setApiKey] = useState(() => loadSavedProvider().apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(() => loadSavedProvider().baseUrl ?? "");
  const [model, setModel] = useState(() => loadSavedProvider().model ?? "");
  const [providerMsg, setProviderMsg] = useState<string | null>(null);
  // 当前登录用户（用户层隔离键）：后端从 session 解析，前端用它拼产物目录
  const [currentUser, setCurrentUser] = useState("");

  const eventSourceRef = useRef<EventSource | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  // 标记本次生成已结束（done 或 error），用于 SSE 断开时不误报"连接已断开"。
  const doneRef = useRef(false);

  const selectedLessonDef = LESSON_OPTIONS.find((item) => item.id === selectedLesson);
  const selectedExample = EXAMPLE_PROBLEMS.find((item) => item.id === selectedProblemId);
  const finished = runState.done;

  // solve 模式当前目标：导入题优先，否则选中例题
  const solveTarget = importedProblem
    ? importedProblem
    : selectedExample
      ? { title: selectedExample.title, problem: { statement: selectedExample.statement, inputFormat: selectedExample.inputFormat, outputFormat: selectedExample.outputFormat, constraints: selectedExample.constraints, samples: selectedExample.samples } }
      : null;

  // 切换模式/课时时重置运行态
  const resetRun = () => {
    closeEventSource();
    doneRef.current = false;
    setRunState(createInitialState(mode));
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    setGenerating(false);
    sessionIdRef.current = null;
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

  // 完成或失败：关 SSE，拉产物列表 + 运行日志（只触发一次，不依赖 generating 状态）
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
    }
  }, [runState.done, runState.error]);

  const saveProvider = async () => {
    setProviderMsg(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/provider`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey || null, base_url: baseUrl || null, model: model || null }),
      });
      const data = await response.json();
      if (!response.ok) {
        setProviderMsg(`模型配置失败：${data.detail ?? response.statusText}`);
      } else {
        setProviderMsg(`模型已配置（${data.model}）`);
      }
    } catch (err) {
      setProviderMsg(`无法连接后端（${API_BASE_URL}）：${String(err)}`);
    }
  };

  // 清空本机保存的模型设置（含 API Key），下次打开不再自动填充
  const clearSavedProvider = () => {
    try {
      localStorage.removeItem(PROVIDER_STORAGE_KEY);
    } catch {
      // 忽略 localStorage 不可用的情况
    }
    setApiKey("");
    setBaseUrl("");
    setModel("");
    setProviderMsg("已清除本机保存的模型设置。");
  };

  const startGeneration = async () => {
    if (!selectedLessonDef || generating) return;
    setError(null);
    setOutputs(null);
    setRawEvents([]);
    doneRef.current = false;

    // 立即进入"执行中"并渲染预热反馈：步骤区等待第一个阶段标记出现，
    // 工具流首条连接消息让用户在 provider 配置期间就能看到页面有反应。
    setGenerating(true);
    setRunState({
      ...createInitialState(mode),
      flow: [{ kind: "agent", text: "正在建立与 Agent 的连接…", ts: Date.now() }],
    });

    try {
      // 1. 配置 provider（表单值优先，否则后端回落环境变量）
      const cfgResponse = await fetch(`${API_BASE_URL}/api/agent/provider`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey || null, base_url: baseUrl || null, model: model || null }),
      });
      const cfgData = await cfgResponse.json();
      if (!cfgResponse.ok) {
        setError(`模型未配置：${cfgData.detail ?? "请在「模型设置」填写 Anthropic API Key。"}`);
        setSettingsOpen(true);
        setGenerating(false);
        setRunState(createInitialState(mode));
        doneRef.current = false;
        return;
      }

      // 2. 构建 prompt 并创建会话
      //    隔离目录（两层）：用户层 agent-output/<username>/ + 会话层 <hex>/
      //    hex 前端生成，后端用它建 agent-output/<username>/<hex>/
      const hexId = generateHexId();
      const outputDir = `frontend/src/agent-output/${currentUser ? `${currentUser}/` : ""}${hexId}`;
      const prompt =
        mode === "solve"
          ? buildAgentPrompt({
              mode,
              lessonTitle: solveTarget?.title ?? "习题",
              description: "",
              problemTitle: solveTarget?.title ?? "习题",
              problem: solveTarget?.problem,
              outputDir,
            })
          : buildAgentPrompt({
              mode,
              lessonTitle: selectedLessonDef.title,
              description: selectedLessonDef.description,
              outputDir,
            });
      const sessionResponse = await fetch(`${API_BASE_URL}/api/agent/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, hex_id: hexId }),
      });
      const sessionData = await sessionResponse.json();
      if (!sessionResponse.ok) {
        setError(`发起生成失败：${sessionData.detail ?? sessionResponse.statusText}`);
        setGenerating(false);
        setRunState(createInitialState(mode));
        doneRef.current = false;
        return;
      }
      sessionIdRef.current = sessionData.session_id;

      // 3. 订阅后端转发的 SSE 事件流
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
    } catch (err) {
      setError(`无法连接后端（${API_BASE_URL}）：${String(err)}`);
      setGenerating(false);
      setRunState(createInitialState(mode));
      doneRef.current = false;
    }
  };

  const contractJson = useMemo(() => {
    const events = runState.steps
      .map((key) => ({ step: key, status: runState.statuses[key] ?? "pending", summary: runState.summaries[key] ?? "" }))
      .filter((item) => item.status !== "pending" || item.summary);
    return JSON.stringify(events, null, 2);
  }, [runState.steps, runState.statuses, runState.summaries]);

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
        <Link className="generate-back-link" to="/chapters/sorting/lessons/bubble-sort">
          <FlaskConical size={16} />
          查看冒泡排序课时页
        </Link>
      </header>

      <div className="generate-grid">
        <aside className="generate-side" aria-label="生成设置">
          <div className="generate-side-title">
            <Bot size={18} />
            <strong>生成模式</strong>
          </div>
          <div className="generate-mode-list">
            {AGENT_MODES.map((item) => (
              <label
                className={`generate-mode-card ${mode === item.key ? "selected" : ""}`}
                key={item.key}
              >
                <input
                  type="radio"
                  name="agent-mode"
                  value={item.key}
                  checked={mode === item.key}
                  onChange={() => {
                    setMode(item.key);
                    resetRun();
                  }}
                />
                <span className="generate-mode-card-text">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </label>
            ))}
          </div>

          {mode === "elicit" ? (
            <>
              <div className="generate-side-title">
                <Bot size={18} />
                <strong>选择课时</strong>
              </div>
              <div className="generate-lesson-list">
                {LESSON_OPTIONS.map((lesson) => (
                  <label
                    className={`generate-lesson-card ${selectedLesson === lesson.id ? "selected" : ""}`}
                    key={lesson.id}
                  >
                    <input
                      type="radio"
                      name="lesson"
                      value={lesson.id}
                      checked={selectedLesson === lesson.id}
                      onChange={() => {
                        setSelectedLesson(lesson.id);
                        resetRun();
                      }}
                    />
                    <span className="generate-lesson-card-title">
                      <strong>{lesson.title}</strong>
                      <small>{lesson.summary}</small>
                    </span>
                    <span className={`generate-lesson-badge ${lesson.ready ? "ready" : "planned"}`}>
                      {lesson.ready ? "已接入" : "待生成"}
                    </span>
                  </label>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="generate-side-title">
                <Bot size={18} />
                <strong>选择例题</strong>
              </div>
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
                        resetRun();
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

              <div className="generate-import">
                <div className="generate-import-head">
                  <span className="generate-import-title">导入 Markdown 题目</span>
                  {importedProblem ? (
                    <span className="generate-import-ok">
                      <CheckCircle2 size={13} />
                      已导入：{importedProblem.title}
                    </span>
                  ) : (
                    <span className="generate-import-hint">粘贴题目描述</span>
                  )}
                </div>
                <textarea
                  className="generate-import-textarea"
                  value={importedMarkdown}
                  onChange={(event) => setImportedMarkdown(event.target.value)}
                  placeholder={"## 题目描述\n…\n\n## 输入格式\n…\n\n## 输出格式\n…\n\n## 样例输入\n```\n…\n```\n\n## 样例输出\n```\n…\n```"}
                  spellCheck={false}
                  rows={5}
                />
                <div className="generate-import-actions">
                  <button
                    type="button"
                    className="generate-import-btn"
                    onClick={() => {
                      const parsed = parseProblemMarkdown(importedMarkdown);
                      if (parsed) {
                        const firstLine = importedMarkdown
                          .split(/\r?\n/)
                          .find((line) => line.trim().startsWith("#"))?.replace(/^#+\s*/, "")
                          .trim();
                        setImportedProblem({ title: firstLine || "导入题目", problem: parsed });
                      } else {
                        setImportedProblem(null);
                      }
                      resetRun();
                    }}
                    disabled={!importedMarkdown.trim()}
                  >
                    <FlaskConical size={14} />
                    解析并用作求解题目
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="button"
            className="generate-start-button"
            disabled={generating}
            onClick={startGeneration}
          >
            {generating ? <Loader2 className="spin" size={24} /> : <Play size={24} />}
            {generating ? "生成中…" : "开始生成"}
          </button>

          <button
            type="button"
            className="generate-settings-toggle"
            onClick={() => setSettingsOpen((value) => !value)}
            aria-expanded={settingsOpen}
          >
            <Settings2 size={15} />
            模型设置
            <ChevronDown size={14} className={settingsOpen ? "" : "generate-settings-caret"} />
          </button>

          {settingsOpen && (
            <div className="generate-settings">
              <p className="generate-settings-note">
                填写后自动保存在本机浏览器，下次打开自动填充；点「保存并应用」立即推送到后端生效。
              </p>
              <label>
                <span>Anthropic API Key</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    persistProviderSetting("apiKey", e.target.value);
                  }}
                  placeholder="sk-ant-…（留空则用后端环境变量）"
                />
              </label>
              <label>
                <span>API Base URL（可选，代理/中转地址）</span>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    persistProviderSetting("baseUrl", e.target.value);
                  }}
                  placeholder="https://api.anthropic.com（默认）"
                />
              </label>
              <label>
                <span>模型</span>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    persistProviderSetting("model", e.target.value);
                  }}
                  placeholder="anthropic/claude-sonnet-4-5"
                />
              </label>
              <div className="generate-settings-actions">
                <button type="button" className="generate-settings-save" onClick={saveProvider}>
                  保存并应用
                </button>
                <button type="button" className="generate-settings-clear" onClick={clearSavedProvider}>
                  清除已保存
                </button>
              </div>
              {providerMsg && <p className="generate-settings-msg">{providerMsg}</p>}
            </div>
          )}

          {error && (
            <p className="generate-error" role="alert">
              {error}
            </p>
          )}
          <p className="generate-hint">
            真实接入：OpenCode Agent 在项目根运行，自动调用 algorithm-interactive-builder Skill，按事件契约实时回传。
          </p>
          <p className="generate-hint">
            目标课时：<strong>{selectedLessonDef?.title}</strong>
          </p>
        </aside>

        <div className="generate-agent" aria-label="Agent 执行面板">
          <div className="generate-agent-head">
            <div className="generate-agent-title">
              <Sparkles size={18} />
              <strong>Agent 执行面板</strong>
              <span className="generate-agent-status">
                {runState.error ? (
                  <span className="failed">生成失败</span>
                ) : finished ? (
                  <span className="done">生成完成</span>
                ) : generating ? (
                  <span className="running">执行中</span>
                ) : (
                  <span className="idle">待开始</span>
                )}
              </span>
            </div>
          </div>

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
                <strong>Agent 产物已生成</strong>
                <span>
                  {outputs.files.slice(0, 8).map((file) => (
                    <span className="generate-output-file" key={file}>
                      {file.replace(/^.*\//, "")}
                    </span>
                  ))}
                  {outputs.files.length > 8 && <span className="generate-output-file">…</span>}
                </span>
                <span>
                  已写入 <code>{outputs.dir}</code>。可直接进入产物页交互体验，或在 SpecLab 校验，或注册进 specRegistry 接入课时。
                </span>
              </div>
              <div className="generate-output-actions">
                <Link
                  className="generate-output-link"
                  to={`/interactive/agent-output?file=${encodeURIComponent(outputs.files[0])}`}
                >
                  <Play size={16} />
                  进入产物交互页
                </Link>
                <Link className="generate-output-link" to="/interactive/spec-lab">
                  <FlaskConical size={16} />
                  在 SpecLab 校验
                </Link>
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
                    : "Agent 已按 Skill 五步流程产出 spec 到 agent-output/ 目录，视频可作为互动兜底。"}
                </span>
              </div>
              <button type="button" onClick={resetRun}>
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
        </div>
      </div>
    </section>
  );
}
