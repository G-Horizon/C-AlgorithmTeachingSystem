import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import InteractiveLessonShell from "./InteractiveLessonShell";
import type { InteractionSpec, SequenceState, UserAction } from "./interactionSpec";

type FeedbackTone = "success" | "retry";
type Feedback = { tone: FeedbackTone; message: string };

type SequenceInteractiveTemplateProps = {
  spec: InteractionSpec<SequenceState>;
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

export default function SequenceInteractiveTemplate({
  spec,
  onComplete,
}: SequenceInteractiveTemplateProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const completionReportedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const currentStep = spec.steps[Math.min(stepIndex, spec.steps.length - 1)];
  const state = currentStep.state;
  const activeTargets = new Set(currentStep.activeTargets);
  const activeIndices = new Set(state.activeIndices ?? []);
  const maxValue = Math.max(1, ...state.items.map((item) => item.value));
  const sortedFrom = state.sortedFrom ?? state.items.length;
  const metaEntries = useMemo(() => Object.entries(state.meta ?? {}), [state.meta]);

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
    }, nextStep.kind === "swap" ? 620 : 360);
  }, [clearTimer, spec.steps, stepIndex]);

  const resolveAction = useCallback(
    (action: UserAction) => {
      if (isPlaying || isResolving || !currentStep.expectedAction) return;
      if (!actionMatches(currentStep.expectedAction, action)) {
        setFeedback({
          tone: "retry",
          message:
            currentStep.expectedAction.type === "keep"
              ? "再看一眼，这一对暂时不用交换。"
              : "再比较一次，左边较大的数要向右移动。",
        });
        return;
      }

      setFeedback({
        tone: "success",
        message: currentStep.expectedAction.type === "keep" ? "判断正确，顺序保持不动。" : "判断正确，大数向右冒泡。",
      });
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
    setDraggedId(null);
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

  const handleItemClick = (itemId: string, index: number) => {
    if (!activeIndices.has(index) || !currentStep.expectedAction) return;
    if (currentStep.expectedAction.type === "swap") {
      resolveAction({ type: "swap", target: itemId });
    } else {
      resolveAction({ type: "keep" });
    }
  };

  const currentPair = (state.activeIndices ?? [])
    .map((index) => state.items[index])
    .filter((item): item is SequenceState["items"][number] => Boolean(item));

  return (
    <InteractiveLessonShell
      title={spec.title}
      description="先判断相邻元素，再用点击或拖拽完成当前步骤。"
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
          {feedback?.message ?? (currentStep.kind === "complete" ? "全部完成，数组已经有序。" : "选择正确操作，也可以使用自动演示。")}
        </div>
      }
    >
      <div className="sequence-template-content">
        <div className="sequence-template-meta">
          <span className="sequence-template-kind">{currentStep.kind}</span>
          {metaEntries.map(([key, value]) => (
            <span key={key}>{key} {value}</span>
          ))}
        </div>

        <div className="sequence-template-stage" role="application" aria-label={currentStep.message}>
          <div className="sequence-template-floor" aria-hidden="true" />
          <div className="sequence-template-array">
            {state.items.map((item, index) => {
              const isActive = activeTargets.has(item.id) || activeIndices.has(index);
              const isSorted = currentStep.kind === "complete" || index >= sortedFrom;
              const barHeight = 54 + (item.value / maxValue) * 150;
              return (
                <div className="sequence-template-slot" key={item.id}>
                  {isActive && <span className="sequence-template-pointer">比较</span>}
                  <button
                    type="button"
                    draggable={Boolean(currentStep.expectedAction)}
                    className={`sequence-template-bar ${isActive ? "active" : ""} ${isSorted ? "sorted" : ""} ${draggedId === item.id ? "dragging" : ""}`}
                    style={{ height: `${barHeight}px` }}
                    aria-label={`数字 ${item.value}`}
                    onClick={() => handleItemClick(item.id, index)}
                    onDragStart={() => setDraggedId(item.id)}
                    onDragEnd={() => setDraggedId(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (draggedId) resolveAction({ type: "drag", source: draggedId, target: item.id });
                      setDraggedId(null);
                    }}
                  >
                    <span>{item.value}</span>
                    <small>{index}</small>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {currentPair.length === 2 && currentStep.expectedAction && (
          <div className="sequence-template-choice" aria-label="当前步骤操作">
            <span>当前比较：{currentPair[0].value} 和 {currentPair[1].value}</span>
            <div>
              <button type="button" onClick={() => resolveAction({ type: "keep" })}>
                保持不动
              </button>
              <button type="button" onClick={() => resolveAction({ type: "swap", target: currentPair[0].id })}>
                交换左边
              </button>
            </div>
          </div>
        )}
      </div>
    </InteractiveLessonShell>
  );
}
