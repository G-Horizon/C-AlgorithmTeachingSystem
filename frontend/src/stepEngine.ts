import { useCallback, useEffect, useRef, useState } from "react";
import type { InteractionSpec, UserAction } from "./interactionSpec";
import { useAppSettings } from "./ThemeContext";

export type FeedbackTone = "success" | "retry";
export type Feedback = { tone: FeedbackTone; message: string };

export type ResolveMessages = {
  retry: string;
  success: string;
};

const DEFAULT_SPEED = 720;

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

export function useStepEngine<TState>(
  spec: InteractionSpec<TState>,
  messages: ResolveMessages,
  slowStepKinds: readonly string[] = [],
  onComplete?: () => void,
  resetToken?: unknown,
) {
  const { settings } = useAppSettings();
  const defaultSpeedDelay =
    settings.demoSpeed === "slow"
      ? 1100
      : settings.demoSpeed === "fast"
        ? 380
        : DEFAULT_SPEED;
  const [speedDelay, setSpeedDelay] = useState(defaultSpeedDelay);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const completionReportedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const specRef = useRef(spec);
  specRef.current = spec;

  useEffect(() => {
    setSpeedDelay(defaultSpeedDelay);
  }, [defaultSpeedDelay]);

  const currentStep = spec.steps[Math.min(stepIndex, spec.steps.length - 1)];

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // 换数据:外部 bump resetToken,引擎整体回到起点
  useEffect(() => {
    if (resetToken === undefined) return;
    clearTimer();
    completionReportedRef.current = false;
    setStepIndex(0);
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  const goToStep = useCallback((nextIndex: number) => {
    const length = specRef.current.steps.length;
    setStepIndex(Math.min(length - 1, Math.max(0, nextIndex)));
    setFeedback(null);
  }, []);

  const advanceAfterAction = useCallback(() => {
    const steps = specRef.current.steps;
    const nextStep = steps[stepIndex + 1];
    if (!nextStep) return;

    setIsResolving(true);
    setStepIndex(stepIndex + 1);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setStepIndex((current) => Math.min(specRef.current.steps.length - 1, current + 1));
      setIsResolving(false);
      setFeedback(null);
      timerRef.current = null;
    }, slowStepKinds.includes(nextStep.kind) ? 620 : 360);
  }, [clearTimer, slowStepKinds, stepIndex]);

  const resolveAction = useCallback(
    (action: UserAction) => {
      if (isPlaying || isResolving || !currentStep.expectedAction) return;
      if (!actionMatches(currentStep.expectedAction, action)) {
        setFeedback({ tone: "retry", message: messages.retry });
        return;
      }
      setFeedback({ tone: "success", message: messages.success });
      advanceAfterAction();
    },
    [advanceAfterAction, currentStep, isPlaying, isResolving, messages],
  );

  const reset = useCallback(() => {
    clearTimer();
    completionReportedRef.current = false;
    setStepIndex(0);
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
  }, [clearTimer]);

  const toggleDemo = useCallback(() => {
    clearTimer();
    setIsResolving(false);
    setFeedback(null);
    if (!isPlaying && stepIndex >= specRef.current.steps.length - 1) {
      setStepIndex(0);
    }
    setIsPlaying((current) => !current);
  }, [clearTimer, isPlaying, stepIndex]);

  const stepForward = useCallback(() => {
    clearTimer();
    setIsResolving(false);
    setFeedback(null);
    setStepIndex((current) => Math.min(specRef.current.steps.length - 1, current + 1));
  }, [clearTimer]);

  const stepBack = useCallback(() => {
    clearTimer();
    setIsResolving(false);
    setFeedback(null);
    setStepIndex((current) => Math.max(0, current - 1));
  }, [clearTimer]);

  // 自动演示
  useEffect(() => {
    if (!isPlaying || isResolving) return;
    if (stepIndex >= specRef.current.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setFeedback(null);
      setStepIndex((current) => Math.min(specRef.current.steps.length - 1, current + 1));
    }, speedDelay);
    return () => window.clearTimeout(timer);
  }, [isPlaying, isResolving, speedDelay, stepIndex]);

  // 完成态
  useEffect(() => {
    if (currentStep.kind === "complete") {
      setIsPlaying(false);
      if (!completionReportedRef.current) {
        completionReportedRef.current = true;
        onComplete?.();
      }
    } else {
      completionReportedRef.current = false;
    }
  }, [currentStep.kind, onComplete]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return {
    stepIndex,
    currentStep,
    isPlaying,
    isResolving,
    feedback,
    speedDelay,
    setSpeedDelay,
    goToStep,
    stepForward,
    stepBack,
    reset,
    toggleDemo,
    resolveAction,
  };
}
