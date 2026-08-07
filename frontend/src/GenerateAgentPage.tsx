import {
  Bot,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

type AgentStepKey =
  | "elicit"
  | "design-doc"
  | "spec-match"
  | "produce"
  | "verify"
  | "analyze"
  | "solve"
  | "design";

type AgentMode = "elicit" | "solve";
type AgentStepStatus = "pending" | "running" | "done";

type AgentStepDef = {
  key: AgentStepKey;
  title: string;
  runningSummary: string;
  doneSummary: string;
};

// 与 Skill 契约一致：{ step, status, summary } 事件流（未来由真实 Agent 按同格式输出）
type AgentEvent = {
  step: AgentStepKey;
  status: AgentStepStatus;
  summary: string;
};

const AGENT_MODES: { key: AgentMode; label: string; hint: string }[] = [
  { key: "elicit", label: "教研提需", hint: "追问教研老师，按五步流程生产互动" },
  { key: "solve", label: "习题求解", hint: "AI 自己解题并通过判题，再交互呈现" },
];

const ELICIT_STEPS: AgentStepDef[] = [
  {
    key: "elicit",
    title: "思路追问",
    runningSummary: "追问中：澄清教学目标与孩子的操作方式……",
    doneSummary: "已确认目标：让孩子通过拖拽大数右移，亲眼看到相邻比较与冒泡过程。受众 4-6 年级，旧版信息过密、视觉引导不足，需减信息、加引导、加反馈。",
  },
  {
    key: "design-doc",
    title: "交互设计文档",
    runningSummary: "整理交互设计：步骤引擎、操作与反馈、儿童友好核对……",
    doneSummary: "已产出 docs/交互设计/bubble-sort-交互设计.md：5 种步骤状态、单条大字提示、错误引导高亮、轮次圆点、完成庆祝；黄金路径与错误路径已定义。",
  },
  {
    key: "spec-match",
    title: "设计规范匹配",
    runningSummary: "对照规范库选择视觉方案、交互模式与组件结构……",
    doneSummary: "已选：语义色（比较黄 / 交换橙 / 完成绿）、呼吸光晕标记可拖元素、橙色虚线框标记错误目标、代码抽屉默认收起、完成弹跳庆祝；组件按 步骤引擎 + 渲染层 + 控制层 结构。",
  },
  {
    key: "produce",
    title: "互动组件生产",
    runningSummary: "生产组件：步骤引擎 → PixiJS 渲染 → 控制层 → 接入课时页……",
    doneSummary: "已产出 BubbleSortGuidedExperience.tsx：先播放同一组数据的视频，再经 handoff 交接到 InteractiveBubbleSortV2 手动复现；跳过演示、再看视频与独立视频兜底均保留，旧版组件文件未删。",
  },
  {
    key: "verify",
    title: "接入与验证",
    runningSummary: "校验中：类型检查、生产构建、全链路检查……",
    doneSummary: "前端 tsc 与生产构建通过；连续体验已验证 video → handoff → interactive 阶段，check_demo.ps1 与浏览器黄金路径待人工确认。",
  },
];

const SOLVE_STEPS: AgentStepDef[] = [
  {
    key: "analyze",
    title: "题目分析",
    runningSummary: "分析中：读懂题目、整理整体思路……",
    doneSummary: "已读懂题目：给定 n 个数，输出从小到大排序后的结果。整体思路：每一轮比较相邻两个数，大数向后冒泡，最多 n-1 轮完成。关键状态：比较、交换、已就位。",
  },
  {
    key: "solve",
    title: "代码求解与判题",
    runningSummary: "求解中：按思路编写 C++ 解并提交判题……",
    doneSummary: "标准解提交判题 Accepted；边界验证通过（2 个数字、已排好序、重复值）；典型错误解（比较方向写反）预期 Wrong Answer 已核验。",
  },
  {
    key: "design",
    title: "交互设计",
    runningSummary: "设计中：把解题过程映射为操作与反馈……",
    doneSummary: "已产出交互设计：孩子拖拽大数右移完成排序；步骤引擎 kind（compare / swap / pass / complete）与代码行一一对应；儿童友好项逐条核对通过。",
  },
  {
    key: "produce",
    title: "互动组件生产",
    runningSummary: "生产中：步骤引擎 → PixiJS 渲染 → 控制层 → 接入……",
    doneSummary: "已产出视频演示 + 互动复现组件并接入题目讲解入口：共用题目数据和步骤语义，video → handoff → interactive 连续过渡；视频兜底保留。",
  },
  {
    key: "verify",
    title: "接入与验证",
    runningSummary: "校验中：类型检查、生产构建、全链路检查……",
    doneSummary: "前端 tsc 与生产构建通过；check_demo.ps1 与浏览器黄金路径待人工确认。",
  },
];

const MODE_STEPS: Record<AgentMode, AgentStepDef[]> = {
  elicit: ELICIT_STEPS,
  solve: SOLVE_STEPS,
};

const LESSON_OPTIONS = [
  {
    id: "bubble-sort",
    title: "冒泡排序",
    ready: true,
    summary: "已接入视频 + V2 互动 · 可跳过 · 视频兜底",
  },
  {
    id: "selection-sort",
    title: "选择排序",
    ready: false,
    summary: "待生成（模拟）",
  },
  {
    id: "insertion-sort",
    title: "插入排序",
    ready: false,
    summary: "待生成（模拟）",
  },
];

const TYPING_SPEED_MS = 28;

export default function GenerateAgentPage() {
  const [mode, setMode] = useState<AgentMode>("elicit");
  const [selectedLesson, setSelectedLesson] = useState("bubble-sort");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [runningKey, setRunningKey] = useState<AgentStepKey | null>(null);
  const [typed, setTyped] = useState("");
  const [finished, setFinished] = useState(false);
  const [generating, setGenerating] = useState(false);
  const timersRef = useRef<number[]>([]);

  const stepStatus = (key: AgentStepKey): AgentStepStatus => {
    const event = events.find((item) => item.step === key);
    if (event) {
      return event.status;
    }
    return key === runningKey ? "running" : "pending";
  };

  const steps = MODE_STEPS[mode];
  const runningDef = steps.find((step) => step.key === runningKey) ?? null;

  useEffect(() => {
    if (!runningDef) {
      return;
    }
    const full = runningDef.runningSummary;
    let index = 0;
    setTyped("");
    const timer = window.setInterval(() => {
      index += 1;
      setTyped(full.slice(0, index));
      if (index >= full.length) {
        window.clearInterval(timer);
      }
    }, TYPING_SPEED_MS);
    return () => window.clearInterval(timer);
  }, [runningDef]);

  useEffect(() => () => timersRef.current.forEach((timer) => window.clearTimeout(timer)), []);

  const startGeneration = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    setEvents([]);
    setFinished(false);
    setGenerating(true);

    let delay = 500;
    steps.forEach((step, index) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setRunningKey(step.key);
          setEvents((current) => [
            ...current.filter((item) => item.step !== step.key),
            { step: step.key, status: "running", summary: step.runningSummary },
          ]);
        }, delay),
      );
      delay += 1600 + step.runningSummary.length * TYPING_SPEED_MS + 300;
      timersRef.current.push(
        window.setTimeout(() => {
          setEvents((current) => [
            ...current.filter((item) => item.step !== step.key),
            { step: step.key, status: "done", summary: step.doneSummary },
          ]);
          setRunningKey(null);
          if (index === steps.length - 1) {
            setFinished(true);
            setGenerating(false);
          }
        }, delay),
      );
      delay += 420;
    });
  };

  const contractJson = useMemo(
    () => JSON.stringify(events, null, 2),
    [events],
  );

  const selectedLessonDef = LESSON_OPTIONS.find((item) => item.id === selectedLesson);

  return (
    <section className="generate-page" aria-label="动画生成控制台">
      <header className="generate-head">
        <div>
          <p className="eyebrow">提需工具 · 实时生成</p>
          <h2>动画生成控制台</h2>
          <p>
            选择一个课时，点击"开始生成"，右侧 Agent 会按 Skill 五步流程逐步执行并展示思考摘要。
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
                    setEvents([]);
                    setFinished(false);
                    setGenerating(false);
                    setRunningKey(null);
                  }}
                />
                <span className="generate-mode-card-text">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </label>
            ))}
          </div>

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
                  onChange={() => setSelectedLesson(lesson.id)}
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

          <button
            type="button"
            className="generate-start-button"
            disabled={generating}
            onClick={startGeneration}
          >
            {generating ? <Loader2 className="spin" size={24} /> : <Play size={24} />}
            {generating ? "生成中…" : "开始生成"}
          </button>
          <p className="generate-hint">
            当前为模拟执行。真实接入（OpenCode Agent）后，将按同一事件契约实时产出组件。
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
                {finished ? (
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
            {steps.map((step, index) => {
              const status = stepStatus(step.key);
              const event = events.find((item) => item.step === step.key);
              return (
                <li
                  className={`generate-step-card ${status}`}
                  key={step.key}
                  aria-current={status === "running" ? "step" : undefined}
                >
                  <div className="generate-step-head">
                    <span className="generate-step-index">{index + 1}</span>
                    <strong>{step.title}</strong>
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
                    {status === "running"
                      ? typed
                      : status === "done"
                        ? event?.summary
                        : "等待执行…"}
                    {status === "running" && <span className="generate-cursor" aria-hidden="true" />}
                  </p>
                </li>
              );
            })}
          </ol>

          <details className="generate-contract">
            <summary>
              <ChevronDown size={16} />
              查看 Agent 事件契约（与 Skill 对接格式一致）
            </summary>
            <pre className="generate-contract-json">{contractJson || "// 点击\"开始生成\"后，这里会流出 { step, status, summary } 事件"}</pre>
          </details>

          {finished && (
            <div className="generate-finish" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>生成完成！</strong>
                <span>互动组件已接入课时页，视频作为兜底。可到冒泡排序课时页体验，或点击"重新生成"再跑一遍流程。</span>
              </div>
              <button type="button" onClick={() => {
                setEvents([]);
                setFinished(false);
                setGenerating(false);
                setRunningKey(null);
              }}>
                <RotateCcw size={18} />
                重新生成
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
