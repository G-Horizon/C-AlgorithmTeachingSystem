import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { InteractionSpec, IntervalState } from "./interactionSpec";
import { usePixiStage } from "./pixiStage";
import { useStepEngine } from "./stepEngine";
import RichLessonFrame from "./RichLessonFrame";
import {
  COLOR_COMPARE,
  COLOR_COMPARE_STROKE,
  COLOR_DEFAULT,
  COLOR_DEFAULT_STROKE,
  COLOR_GLOW,
  COLOR_GLOW_LIGHT,
  COLOR_SORTED,
  COLOR_SORTED_STROKE,
  COLOR_SWAP,
  COLOR_SWAP_STROKE,
  drawGlow,
  makeLabel,
  playBounce,
} from "./pixiFx";
import { useAppSettings } from "./ThemeContext";

type PixiIntervalInteractiveTemplateProps = {
  spec: InteractionSpec<IntervalState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type IntervalView = {
  bar: Graphics;
  label: Text;
};

const MESSAGES = {
  retry: "再想想，先判断当前这一个该不该选。",
  success: "做对了！",
};

const BAR_H = 34;
const ROW_GAP = 14;
const TIME_PAD = 46;

function xFor(time: number, maxTime: number, width: number) {
  return TIME_PAD + (time / Math.max(1, maxTime)) * (width - TIME_PAD * 2);
}

export default function PixiIntervalInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiIntervalInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["result"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, IntervalView>());
  const glowRef = useRef<Graphics>(new Graphics());
  const axisRef = useRef<Graphics | null>(null);
  const tickRefs = useRef<Text[]>([]);

  const state = currentStep.state;
  const activeTargets = useMemo(() => new Set(currentStep.activeTargets), [currentStep.activeTargets]);
  const selectedCount = state.selected?.length ?? 0;

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;
    const { width, height } = app.screen;
    const topY = 30;

    // 时间轴刻度(缓存 axis 与 tick 文本,避免每步泄漏节点)
    let axis = axisRef.current;
    if (!axis) {
      axis = new Graphics();
      axisRef.current = axis;
    }
    axis.clear();
    while (tickRefs.current.length <= state.maxTime) {
      const tick = makeLabel("", 10, isLight ? 0x667085 : 0xa7b5c9);
      tickRefs.current.push(tick);
      app.stage.addChild(tick);
    }
    for (let t = 0; t <= state.maxTime; t += 1) {
      const x = xFor(t, state.maxTime, width);
      axis.moveTo(x, topY - 8);
      axis.lineTo(x, topY - 2);
      const tick = tickRefs.current[t];
      tick.text = String(t);
      tick.position.set(x, topY - 24);
      tick.anchor.set(0.5);
      tick.style.fill = isLight ? 0x667085 : 0xa7b5c9;
    }
    axis.stroke({ color: isLight ? 0xb9c9da : 0x41536c, width: 1.5 });
    if (axis.parent !== app.stage) app.stage.addChild(axis);

    state.intervals.forEach((item, index) => {
      let view = viewsRef.current.get(item.id);
      if (!view) {
        const bar = new Graphics();
        const label = makeLabel(item.label ?? "", 12, 0xffffff);
        app.stage.addChild(bar);
        app.stage.addChild(label);
        view = { bar, label };
        viewsRef.current.set(item.id, view);
      }
      const y = topY + 14 + index * (BAR_H + ROW_GAP);
      const x1 = xFor(item.start, state.maxTime, width);
      const x2 = xFor(item.end, state.maxTime, width);

      const status = item.status ?? "pending";
      const isActive = activeTargets.has(item.id);
      const isHint = feedback?.tone === "retry" && isActive;

      let fill = COLOR_DEFAULT;
      let stroke = COLOR_DEFAULT_STROKE;
      if (status === "selected") {
        fill = COLOR_SORTED;
        stroke = COLOR_SORTED_STROKE;
      } else if (status === "rejected") {
        fill = isLight ? 0x94a3b8 : 0x475569;
        stroke = isLight ? 0x64748b : 0x334155;
      } else if (isActive) {
        fill = COLOR_COMPARE;
        stroke = COLOR_COMPARE_STROKE;
      }

      view.bar.clear();
      view.bar.roundRect(0, 0, Math.max(10, x2 - x1), BAR_H, 8);
      view.bar.fill(fill);
      view.bar.stroke({ color: stroke, width: isHint ? 5 : 2 });
      view.bar.position.set(x1, y);

      view.label.text = `${item.label}  ${item.start}-${item.end}`;
      view.label.style.fill = isLight ? 0x1d2a3f : 0xffffff;
      view.label.position.set(x1 + Math.max(10, x2 - x1) / 2, y + BAR_H / 2);
      view.label.anchor.set(0.5);
    });

    viewsRef.current.forEach((view, id) => {
      if (!state.intervals.some((item) => item.id === id)) {
        app.stage.removeChild(view.bar, view.label);
        viewsRef.current.delete(id);
      }
    });

    const activeRects = state.intervals
      .filter((item) => activeTargets.has(item.id))
      .map((item, index) => {
        const y = topY + 14 + index * (BAR_H + ROW_GAP);
        const x1 = xFor(item.start, state.maxTime, width);
        const x2 = xFor(item.end, state.maxTime, width);
        return { x: x1, y, width: Math.max(10, x2 - x1), height: BAR_H };
      })
      .filter((rect): rect is { x: number; y: number; width: number; height: number } => Boolean(rect));
    drawGlow(glowRef.current, activeRects, isLight ? COLOR_GLOW_LIGHT : COLOR_GLOW, 4, 12);
    if (glowRef.current.parent !== app.stage) app.stage.addChild(glowRef.current);

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.bar.position.x,
        y: view.bar.position.y,
        setPosition: (x: number, y: number) => view.bar.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [activeTargets, appRef, currentStep.kind, feedback?.tone, settings.theme, stageReady, state.intervals, state.maxTime]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const total = state.intervals.length;
  const activeItem = state.pointer ? state.intervals.find((item) => item.id === state.pointer) : undefined;
  const activeIndex = activeItem ? state.intervals.indexOf(activeItem) + 1 : 0;

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "先按结束时间从小到大排好。";
    if (currentStep.kind === "decide") return currentStep.message;
    if (currentStep.kind === "result") return currentStep.message;
    return `完成！一共选了 ${selectedCount} 个活动。`;
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "decide") return <span>点一下按钮，判断这一个该选还是该跳过。</span>;
    if (currentStep.kind === "complete") return <strong>所有活动都判断完，选出最多的一批！</strong>;
    return <span>看区间条，按结束时间依次扫描。</span>;
  })();

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="区间交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: Math.max(1, total), current: Math.max(1, activeIndex), label: `决策 ${activeIndex}/${total} · 已选 ${selectedCount}` }}
      isPlaying={isPlaying}
      onPrevious={stepIndex > 0 ? engine.stepBack : undefined}
      onNext={stepIndex < spec.steps.length - 1 ? engine.stepForward : undefined}
      onToggleDemo={currentStep.kind === "ready" ? engine.stepForward : engine.toggleDemo}
      playLabel={currentStep.kind === "ready" ? "开始操作" : undefined}
      onReset={engine.reset}
      feedback={feedbackNode}
      code={spec.code}
      activeCodeLine={currentStep.codeLine}
      speedDelay={speedDelay}
      setSpeedDelay={setSpeedDelay}
      codeDefaultOpen={codeDefaultOpen}
      belowStage={
        currentStep.kind === "decide" && activeItem ? (
          <div className="rich-interval-choice" aria-label="当前步骤操作">
            <span>判断 {activeItem.label}（{activeItem.start}-{activeItem.end}）：</span>
            <div>
              <button
                type="button"
                onClick={() => engine.resolveAction({ type: "select", target: activeItem.id })}
                disabled={isResolving || isPlaying}
              >
                选它
              </button>
              <button
                type="button"
                onClick={() => engine.resolveAction({ type: "select", target: `skip-${activeItem.id}` })}
                disabled={isResolving || isPlaying}
              >
                跳过
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="pixi-canvas-mount" ref={canvasMountRef} />
      {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}
    </RichLessonFrame>
  );
}
