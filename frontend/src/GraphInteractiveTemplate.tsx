import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import InteractiveLessonShell from "./InteractiveLessonShell";
import type { GraphState, InteractionSpec, UserAction } from "./interactionSpec";

type FeedbackTone = "success" | "retry";
type Feedback = { tone: FeedbackTone; message: string };

type GraphInteractiveTemplateProps = {
  spec: InteractionSpec<GraphState>;
  onComplete?: () => void;
};

const SPEED_MS = 720;

function actionMatches(expected: UserAction | undefined, actual: UserAction) {
  if (!expected) return false;
  if (expected.type === "swap" && actual.type === "drag") {
    return expected.target === actual.source;
  }
  if (expected.type !== actual.type) return false;
  if (expected.target && expected.target !== actual.target) return false;
  if (expected.source && expected.source !== actual.source) return false;
  return true;
}

export default function GraphInteractiveTemplate({
  spec,
  onComplete,
}: GraphInteractiveTemplateProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const completionReportedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const currentStep = spec.steps[Math.min(stepIndex, spec.steps.length - 1)];
  const state = currentStep.state;
  const activeTargets = new Set(currentStep.activeTargets);
  const activeTargetNodes = state.nodes.filter((node) => activeTargets.has(node.id));
  const queueIds = new Set(state.queue);
  const metaEntries = useMemo(() => Object.entries(state.meta ?? {}), [state.meta]);
  const nodeById = useMemo(
    () => new Map(state.nodes.map((node) => [node.id, node])),
    [state.nodes],
  );
  const edges = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<[string, string]> = [];
    for (const node of state.nodes) {
      for (const neighbor of node.neighbors) {
        const key = node.id < neighbor ? `${node.id}|${neighbor}` : `${neighbor}|${node.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push([node.id, neighbor]);
        }
      }
    }
    return result;
  }, [state.nodes]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const goToStep = useCallback(
    (nextIndex: number) => {
      setStepIndex(Math.min(spec.steps.length - 1, Math.max(0, nextIndex)));
      setFeedback(null);
    },
    [spec.steps.length],
  );

  const advanceAfterAction = useCallback(() => {
    const nextStep = spec.steps[stepIndex + 1];
    if (!nextStep) return;

    setIsResolving(true);
    setStepIndex(stepIndex + 1);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setStepIndex((current) => Math.min(spec.steps.length - 1, current + 1));
      setIsResolving(false);
      setFeedback(null);
      timerRef.current = null;
    }, nextStep.kind === "expand" || nextStep.kind === "enqueue" ? 620 : 360);
  }, [clearTimer, spec.steps, stepIndex]);

  const resolveAction = useCallback(
    (action: UserAction) => {
      if (isPlaying || isResolving || !currentStep.expectedAction) return;
      if (!actionMatches(currentStep.expectedAction, action)) {
        setFeedback({ tone: "retry", message: "再想想，先点当前扩散到的邻居。" });
        return;
      }
      setFeedback({ tone: "success", message: "做对了，继续扩散。" });
      advanceAfterAction();
    },
    [advanceAfterAction, currentStep, isPlaying, isResolving],
  );

  const reset = useCallback(() => {
    clearTimer();
    completionReportedRef.current = false;
    setStepIndex(0);
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
  }, [clearTimer]);

  useEffect(() => {
    if (!isPlaying || isResolving || currentStep.kind === "complete") return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setStepIndex((current) => Math.min(spec.steps.length - 1, current + 1));
      timerRef.current = null;
    }, SPEED_MS);
    return clearTimer;
  }, [clearTimer, currentStep.kind, isPlaying, isResolving, spec.steps.length, stepIndex]);

  useEffect(() => {
    if (currentStep.kind === "complete") {
      setIsPlaying(false);
      if (!completionReportedRef.current) {
        completionReportedRef.current = true;
        onComplete?.();
      }
    }
  }, [currentStep.kind, onComplete]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const handleNodeClick = (nodeId: string) => {
    if (!currentStep.expectedAction) return;
    resolveAction({ type: "select", target: nodeId });
  };

  return (
    <InteractiveLessonShell
      title={spec.title}
      description="按顺序点击节点，观察距离如何一层层扩散。"
      prompt={currentStep.message}
      progress={{ current: Math.min(spec.steps.length, stepIndex + 1), total: spec.steps.length, label: "算法步骤" }}
      controls={spec.controls}
      isPlaying={isPlaying}
      onPrevious={stepIndex > 0 ? () => goToStep(stepIndex - 1) : undefined}
      onNext={stepIndex < spec.steps.length - 1 ? () => goToStep(stepIndex + 1) : undefined}
      onToggleAutoplay={() => setIsPlaying((playing) => !playing)}
      onReset={reset}
      code={spec.code}
      activeCodeLine={currentStep.codeLine}
      feedback={
        <div className={`sequence-feedback-${feedback?.tone ?? "neutral"}`}>
          {feedback?.message ?? (currentStep.kind === "complete" ? "全部访问完成，距离已经填好。" : "选择要访问的节点，也可以使用自动演示。")}
        </div>
      }
    >
      <div className="graph-template-content">
        <div className="graph-template-meta">
          <span className="graph-template-kind">{currentStep.kind}</span>
          {metaEntries.map(([key, value]) => (
            <span key={key}>{key} {value}</span>
          ))}
        </div>

        <div className="graph-template-stage" role="application" aria-label={currentStep.message}>
          <svg className="graph-template-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
            {edges.map(([fromId, toId]) => {
              const from = nodeById.get(fromId);
              const to = nodeById.get(toId);
              if (!from || !to) return null;
              return (
                <line
                  key={`${fromId}-${toId}`}
                  className="graph-template-edge"
                  x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                />
              );
            })}
            {state.nodes.map((node) => {
              const isActive = activeTargets.has(node.id);
              const isInQueue = queueIds.has(node.id);
              const isVisited = typeof node.dist === "number" && node.dist >= 0;
              const classes = [
                "graph-template-node",
                isActive ? "active" : "",
                isInQueue ? "inqueue" : "",
                isVisited ? "visited" : "",
              ].filter(Boolean).join(" ");
              return (
                <g key={node.id} className={classes} transform={`translate(${node.x} ${node.y})`} onClick={() => handleNodeClick(node.id)}>
                  <circle className="graph-template-node-hit" r="6" />
                  <circle className="graph-template-node-ring" r="4.2" />
                  <text className="graph-template-node-label" textAnchor="middle" dy="1.6">{node.label}</text>
                  <text className="graph-template-node-dist" textAnchor="middle" dy="-5.4">
                    {typeof node.dist === "number" ? node.dist : "?"}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="graph-template-queue" aria-label="当前队列">
          <span className="graph-template-queue-title">队列</span>
          {state.queue.length === 0 ? (
            <span className="graph-template-queue-empty">空</span>
          ) : (
            state.queue.map((id) => {
              const node = nodeById.get(id);
              return <span key={id} className="graph-template-queue-chip">{node?.label ?? id}</span>;
            })
          )}
        </div>

        {activeTargetNodes.length > 0 && currentStep.expectedAction && (
          <div className="graph-template-choice" aria-label="当前步骤操作">
            <span>接下来访问：</span>
            <div>
              {activeTargetNodes.map((node) => (
                <button key={node.id} type="button" onClick={() => resolveAction({ type: "select", target: node.id })}>
                  访问 {node.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </InteractiveLessonShell>
  );
}
