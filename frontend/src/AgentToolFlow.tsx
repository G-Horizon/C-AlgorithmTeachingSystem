import {
  Bot,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  Loader2,
  MessageSquare,
  SquareTerminal,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ToolFlowItem, ToolStatus } from "./agentEventMapping";

type AgentToolFlowProps = {
  items: ToolFlowItem[];
};

/** 阶段 key → 中文名（reasoning 分组标题用）。 */
const STEP_LABELS: Record<string, string> = {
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

/** 状态徽章（参考 cherry-studio 的 ToolStatusIndicator）。 */
function StatusBadge({ status }: { status?: ToolStatus }) {
  if (!status) return null;
  if (status === "running") {
    return (
      <span className="agent-tool-status running" aria-label="运行中">
        <Loader2 size={12} className="spin" />
        <span>运行中</span>
      </span>
    );
  }
  if (status === "done") {
    return (
      <span className="agent-tool-status done" aria-label="完成">
        <CheckCircle2 size={12} />
        <span>完成</span>
      </span>
    );
  }
  return (
    <span className="agent-tool-status error" aria-label="失败">
      <XCircle size={12} />
      <span>失败</span>
    </span>
  );
}

/** 解析 bash 输出的 XML 结构（stdout/stderr/exit_code），参考 cherry BashOutputTool。 */
const BASH_STDOUT_RE = /<stdout>([\s\S]*?)<\/stdout>/;
const BASH_STDERR_RE = /<stderr>([\s\S]*?)<\/stderr>/;
const BASH_EXIT_RE = /<exit_code>([\s\S]*?)<\/exit_code>/;

function parseBashOutput(output: string): {
  stdout?: string;
  stderr?: string;
  exitCode?: string;
} | null {
  try {
    const hasTags = /<(stdout|stderr|exit_code)>/.test(output);
    if (!hasTags) return null;
    const get = (re: RegExp) => re.exec(output)?.[1]?.trim();
    const parsed = { stdout: get(BASH_STDOUT_RE), stderr: get(BASH_STDERR_RE), exitCode: get(BASH_EXIT_RE) };
    if (!parsed.stdout && !parsed.stderr && !parsed.exitCode) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 剥离 system-reminder 等模型自注标签，参考 cherry ReadTool。 */
function stripReminders(text: string): string {
  return text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, "").trim();
}

function ToolIcon({ item, active }: { item: ToolFlowItem; active?: boolean }) {
  if (item.kind === "shell") return <SquareTerminal size={15} />;
  if (item.kind === "skill") return <Bot size={15} />;
  if (item.kind === "reasoning") return <Brain size={15} />;
  if (item.kind === "agent") return <FileText size={15} />;
  // turn：只有"最后一条且仍在等待"时才转圈，过时回合显示静态图标
  if (active) return <Loader2 size={15} className="spin" />;
  return <MessageSquare size={15} />;
}

function ReasoningCard({
  item,
  isExpanded,
  onToggle,
}: {
  item: Extract<ToolFlowItem, { kind: "reasoning" }>;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`agent-tool-card kind-reasoning ${isExpanded ? "expanded" : ""}`}>
      <button type="button" className="agent-tool-head" onClick={onToggle} aria-expanded={isExpanded}>
        <span className="agent-tool-icon">
          <ToolIcon item={item} />
        </span>
        <span className="agent-tool-label">
          <strong className="agent-tool-title">思考过程</strong>
        </span>
        <ChevronRight size={14} className={`agent-tool-caret ${isExpanded ? "open" : ""}`} />
      </button>
      {isExpanded && (
        <div className="agent-tool-body">
          <pre className="agent-tool-output">{item.text}</pre>
        </div>
      )}
    </div>
  );
}

export default function AgentToolFlow({ items }: AgentToolFlowProps) {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLOListElement | null>(null);
  // 用户是否停在列表底部附近（自动跟随最新进度）
  const nearBottomRef = useRef(true);

  // 只显示最新 3 条，其余折叠（点"展开更多"查看）
  const COLLAPSE_LIMIT = 3;
  const collapsedItems = showAll ? items : items.slice(-COLLAPSE_LIMIT);
  const hiddenCount = items.length - collapsedItems.length;

  // 新条目加入时自动滚到底部（默认浏览最新进度）
  useEffect(() => {
    const el = listRef.current;
    if (!el || !nearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [collapsedItems.length]);

  if (items.length === 0) {
    return (
      <div className="agent-flow-empty">
        <Bot size={16} />
        等待 Agent 输出执行细节…
      </div>
    );
  }

  const toggleItem = (key: string) =>
    setExpanded((cur) => ({ ...cur, [key]: !cur[key] }));

  // 汇总各状态数量，展示在头部
  const getStatus = (it: ToolFlowItem): ToolStatus | undefined =>
    (it.kind === "shell" || it.kind === "agent") && "status" in it ? it.status : undefined;
  const doneCount = items.filter((it) => getStatus(it) === "done").length;
  const runningCount = items.filter((it) => getStatus(it) === "running").length;
  const errorCount = items.filter((it) => getStatus(it) === "error").length;

  // 思考细节：按所属阶段分组（保持阶段出现顺序），其余条目按时间序
  const reasoningItems = collapsedItems.filter(
    (it): it is Extract<ToolFlowItem, { kind: "reasoning" }> => it.kind === "reasoning",
  );
  const otherItems = collapsedItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.kind !== "reasoning");
  const reasoningGroups: Array<{ stepKey: string; label: string; entries: typeof reasoningItems }> = [];
  for (const it of reasoningItems) {
    const stepKey = it.stepKey ?? "其他";
    let group = reasoningGroups.find((g) => g.stepKey === stepKey);
    if (!group) {
      group = { stepKey, label: STEP_LABELS[stepKey] ?? stepKey, entries: [] };
      reasoningGroups.push(group);
    }
    group.entries.push(it);
  }

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 48;
  };

  return (
    <div className="agent-flow">
      <div className="agent-flow-head">
        <button
          type="button"
          className="agent-flow-toggle"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          <ChevronDown size={15} className={open ? "agent-flow-caret" : "agent-flow-caret closed"} />
          执行细节（{items.length} 条）
        </button>
        {runningCount > 0 && <span className="agent-flow-head-badge running">{runningCount} 运行中</span>}
        {doneCount > 0 && <span className="agent-flow-head-badge done">{doneCount} 完成</span>}
        {errorCount > 0 && <span className="agent-flow-head-badge error">{errorCount} 失败</span>}
      </div>
      {open && (
        <ol
          className="agent-flow-list"
          ref={listRef}
          onScroll={onScroll}
        >
          {/* 思考细节：按阶段分组，不同阶段的思考分开展示 */}
          {reasoningGroups.length > 0 && (
            <>
              {reasoningGroups.map((group) => (
                <li className="agent-reasoning-group" key={group.stepKey}>
                  <div className="agent-reasoning-group-title">
                    <Brain size={12} />
                    {group.label} · 思考
                  </div>
                  <div className="agent-reasoning-group-list">
                    {group.entries.map((item) => {
                      const key = `${group.stepKey}-${item.partId ?? item.ts}`;
                      return (
                        <ReasoningCard
                          key={key}
                          item={item}
                          isExpanded={Boolean(expanded[key])}
                          onToggle={() => toggleItem(key)}
                        />
                      );
                    })}
                  </div>
                </li>
              ))}
            </>
          )}

          {/* 其余条目（工具调用 / 回合 / skill）按时间序 */}
          {otherItems.map(({ item, index }) => {
            const isExpanded = Boolean(expanded[`other-${index}`]);
            // 可展开：shell/agent 有 output
            const canExpand =
              (item.kind === "shell" || item.kind === "agent") && item.output !== undefined;
            const displayText =
              item.kind === "shell"
                ? item.command
                : item.kind === "turn"
                  ? item.title
                  : item.kind === "skill"
                    ? `加载 skill：${item.name}`
                    : item.text;
            let body: React.ReactNode = null;
            if ((item.kind === "shell" || item.kind === "agent") && item.output !== undefined && isExpanded) {
              const cleaned = stripReminders(item.output);
              if (item.kind === "shell") {
                const parsed = parseBashOutput(item.output);
                if (parsed && (parsed.stdout || parsed.stderr)) {
                  body = (
                    <div className="agent-tool-bash">
                      {parsed.stdout && (
                        <div>
                          <div className="agent-tool-section-label">输出</div>
                          <pre className="agent-tool-output">{stripReminders(parsed.stdout)}</pre>
                        </div>
                      )}
                      {parsed.stderr && (
                        <div>
                          <div className="agent-tool-section-label">错误输出</div>
                          <pre className="agent-tool-output error">{stripReminders(parsed.stderr)}</pre>
                        </div>
                      )}
                      {parsed.exitCode !== undefined && (
                        <div className="agent-tool-exit">
                          退出码：<code>{parsed.exitCode}</code>
                        </div>
                      )}
                    </div>
                  );
                } else {
                  body = <pre className="agent-tool-output">{cleaned}</pre>;
                }
              } else {
                body = <pre className="agent-tool-output">{cleaned}</pre>;
              }
            }
            return (
              <li
                className={`agent-tool-card kind-${item.kind} ${canExpand ? "expandable" : ""} ${
                  isExpanded ? "expanded" : ""
                }`}
                key={`other-${index}`}
              >
                {canExpand ? (
                  <button
                    type="button"
                    className="agent-tool-head"
                    onClick={() => toggleItem(`other-${index}`)}
                    aria-expanded={isExpanded}
                  >
                    <span className="agent-tool-icon">
                      <ToolIcon item={item} />
                    </span>
                    <span className="agent-tool-label">
                      {item.kind === "shell" && <code className="agent-tool-command">$ {displayText}</code>}
                      {item.kind !== "shell" && <strong className="agent-tool-title">{displayText}</strong>}
                    </span>
                    <StatusBadge status={getStatus(item)} />
                    <ChevronRight size={14} className={`agent-tool-caret ${isExpanded ? "open" : ""}`} />
                  </button>
                ) : (
                  <div className="agent-tool-head">
                    <span className="agent-tool-icon">
                      <ToolIcon
                        item={item}
                        active={item.kind === "turn" && index === collapsedItems.length - 1}
                      />
                    </span>
                    <span className="agent-tool-label">
                      <strong className="agent-tool-title">{displayText}</strong>
                      {item.kind === "turn" && item.detail && (
                        <span className="agent-tool-detail">{item.detail}</span>
                      )}
                      {item.kind === "turn" && item.files && item.files.length > 0 && (
                        <span className="agent-tool-files">{item.files.join("、")}</span>
                      )}
                    </span>
                  </div>
                )}
                {canExpand && isExpanded && body && <div className="agent-tool-body">{body}</div>}
              </li>
            );
          })}
        </ol>
      )}
      {/* 折叠：只显示最新 3 条时，提供展开更多 */}
      {hiddenCount > 0 && (
        <div className="agent-flow-more">
          <button type="button" onClick={() => setShowAll((value) => !value)}>
            <ChevronUp size={14} />
            {showAll ? "收起，只看最新 3 条" : `展开更早的 ${hiddenCount} 条`}
          </button>
        </div>
      )}
    </div>
  );
}
