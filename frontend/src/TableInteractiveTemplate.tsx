import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import InteractiveLessonShell from "./InteractiveLessonShell";
import type { InteractionSpec, TableState, UserAction } from "./interactionSpec";

type FeedbackTone = "success" | "retry";
type Feedback = { tone: FeedbackTone; message: string };

type TableInteractiveTemplateProps = {
  spec: InteractionSpec<TableState>;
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

type Arrow = { x1: number; y1: number; x2: number; y2: number };

export default function TableInteractiveTemplate({
  spec,
  onComplete,
}: TableInteractiveTemplateProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const arrowMarkerId = useId().replace(/:/g, "");
  const completionReportedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const currentStep = spec.steps[Math.min(stepIndex, spec.steps.length - 1)];
  const state = currentStep.state;
  const activeCellId = state.activeCell;
  const sourceIds = new Set(state.sources ?? []);
  const metaEntries = useMemo(() => Object.entries(state.meta ?? {}), [state.meta]);
  const cellById = useMemo(() => {
    const map = new Map<string, (typeof state.grid)[number][number]>();
    for (const row of state.grid) {
      for (const cell of row) map.set(cell.id, cell);
    }
    return map;
  }, [state.grid]);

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
    }, nextStep.kind === "fill" ? 620 : 360);
  }, [clearTimer, spec.steps, stepIndex]);

  const resolveAction = useCallback(
    (action: UserAction) => {
      if (isPlaying || isResolving || !currentStep.expectedAction) return;
      if (!actionMatches(currentStep.expectedAction, action)) {
        setFeedback({ tone: "retry", message: "再想想，先选当前要填的格子。" });
        return;
      }
      setFeedback({ tone: "success", message: "做对了，状态已记录。" });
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
    setArrows([]);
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

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !activeCellId) {
      setArrows([]);
      return;
    }
    const activeEl = cellRefs.current[activeCellId];
    if (!activeEl) {
      setArrows([]);
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const nextArrows: Arrow[] = [];
    for (const sourceId of state.sources ?? []) {
      const sourceEl = cellRefs.current[sourceId];
      if (!sourceEl) continue;
      const sourceRect = sourceEl.getBoundingClientRect();
      nextArrows.push({
        x1: sourceRect.left + sourceRect.width / 2 - stageRect.left,
        y1: sourceRect.top + sourceRect.height / 2 - stageRect.top,
        x2: activeRect.left + activeRect.width / 2 - stageRect.left,
        y2: activeRect.top + activeRect.height / 2 - stageRect.top,
      });
    }
    setArrows(nextArrows);
  }, [activeCellId, state.sources, state.grid]);

  const handleCellClick = (cellId: string) => {
    if (!currentStep.expectedAction) return;
    resolveAction({ type: "select", target: cellId });
  };

  return (
    <InteractiveLessonShell
      title={spec.title}
      description="点选要填的格子，观察状态如何从左往右推。"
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
          {feedback?.message ?? (currentStep.kind === "complete" ? "表格填满，答案已经出来了。" : "选择要填的格子，也可以使用自动演示。")}
        </div>
      }
    >
      <div className="table-template-content">
        <div className="table-template-meta">
          <span className="table-template-kind">{currentStep.kind}</span>
          {metaEntries.map(([key, value]) => (
            <span key={key}>{key} {value}</span>
          ))}
        </div>

        <div className="table-template-stage" role="application" aria-label={currentStep.message}>
          <div className="table-template-arrows" ref={stageRef}>
            <svg
              className="table-template-arrows-svg"
              aria-hidden="true"
              width="100%"
              height="100%"
            >
              <defs>
                <marker
                  id={arrowMarkerId}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" />
                </marker>
              </defs>
              {arrows.map((arrow, index) => (
                <line
                  key={index}
                  className="table-template-arrow-line"
                  x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2}
                  markerEnd={`url(#${arrowMarkerId})`}
                />
              ))}
            </svg>
            <div className="table-template-grid" style={{ gridTemplateColumns: `repeat(${state.colHeaders?.length ?? state.grid[0]?.length ?? 1}, minmax(0, 1fr))` }}>
              {state.colHeaders?.map((header, index) => (
                <span className="table-template-colhead" key={`${header}-${index}`}>{header}</span>
              ))}
              {state.grid.map((row, rowIndex) => (
                <div className="table-template-row" key={rowIndex} style={{ gridColumn: `1 / -1`, display: "grid", gridTemplateColumns: `repeat(${state.grid[0]?.length ?? 1}, minmax(0, 1fr))` }}>
                  {row.map((cell) => {
                    const isActive = cell.id === activeCellId;
                    const isSource = sourceIds.has(cell.id);
                    const statusClass = cell.status ? `status-${cell.status}` : "";
                    const classes = [
                      "table-template-cell",
                      isActive ? "active" : "",
                      isSource ? "source" : "",
                      statusClass,
                    ].filter(Boolean).join(" ");
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        ref={(el) => {
                          cellRefs.current[cell.id] = el;
                        }}
                        className={classes}
                        aria-label={`${cell.label}${cell.value ? ` 为 ${cell.value}` : ""}`}
                        onClick={() => handleCellClick(cell.id)}
                      >
                        <span className="table-template-cell-label">{cell.label}</span>
                        {cell.value !== undefined && <strong>{cell.value}</strong>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {activeCellId && currentStep.expectedAction && (
          <div className="table-template-choice" aria-label="当前步骤操作">
            {(() => {
              const cell = cellById.get(activeCellId);
              return (
                <span>
                  填 {cell?.label ?? activeCellId}：
                  <button type="button" onClick={() => resolveAction({ type: "select", target: activeCellId })}>
                    {cell?.value ?? "填好"}
                  </button>
                </span>
              );
            })()}
          </div>
        )}
      </div>
    </InteractiveLessonShell>
  );
}
