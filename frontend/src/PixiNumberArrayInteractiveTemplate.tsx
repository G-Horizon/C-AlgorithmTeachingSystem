import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { InteractionSpec, NumberArrayState, NumberDigit } from "./interactionSpec";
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

type PixiNumberArrayInteractiveTemplateProps = {
  spec: InteractionSpec<NumberArrayState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type DigitView = {
  block: Graphics;
  value: Text;
  label: Text;
};

const MESSAGES = {
  retry: "再想想，先点当前要计算的那一列。",
  success: "做对了，继续向前进位。",
};

const CELL_W = 46;
const CELL_H = 44;
const LABEL_W = 74;
const ROW_H = 66;
const GAP = 4;

export default function PixiNumberArrayInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiNumberArrayInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["write", "sum"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, DigitView>());
  const glowRef = useRef<Graphics>(new Graphics());

  const state = currentStep.state;
  const activeDigits = useMemo(() => new Set(state.activeDigits ?? []), [state.activeDigits]);
  const maxCols = useMemo(() => Math.max(...state.rows.map((row) => row.length)), [state.rows]);

  const layout = useCallback(
    (index: number) => {
      const gridW = maxCols * CELL_W + (maxCols - 1) * GAP;
      const x = (stageSize.width - gridW) / 2;
      return x + index * (CELL_W + GAP);
    },
    [maxCols, stageSize.width],
  );

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;

    state.rows.forEach((row, rowIndex) => {
      const rowLabel = state.rowLabels?.[rowIndex];
      if (rowLabel) {
        const label = makeLabel(rowLabel, 13, isLight ? 0x667085 : 0xa7b5c9);
        label.position.set(20, 24 + rowIndex * ROW_H + CELL_H / 2);
        app.stage.addChild(label);
      }
      row.forEach((digit, col) => {
        const id = digit.id;
        let view = viewsRef.current.get(id);
        if (!view) {
          const block = new Graphics();
          const value = makeLabel("", 20, 0xffffff);
          const label = makeLabel("", 10, 0xffffff);
          app.stage.addChild(block);
          app.stage.addChild(value);
          app.stage.addChild(label);
          view = { block, value, label };
          viewsRef.current.set(id, view);
        }
        const x = layout(col);
        const y = 18 + rowIndex * ROW_H;

        const isActive = activeDigits.has(id);
        const isHint = feedback?.tone === "retry" && isActive;
        let fill = COLOR_DEFAULT;
        let stroke = COLOR_DEFAULT_STROKE;
        if (digit.status === "result") {
          fill = COLOR_SORTED;
          stroke = COLOR_SORTED_STROKE;
        } else if (digit.status === "pending") {
          fill = isLight ? 0xf3f7fc : 0x111c2d;
          stroke = isLight ? 0xd9e0ea : 0x33445c;
        } else if (isActive || digit.status === "active") {
          fill = COLOR_COMPARE;
          stroke = COLOR_COMPARE_STROKE;
        }

        view.block.clear();
        view.block.roundRect(0, 0, CELL_W, CELL_H, 9);
        view.block.fill(fill);
        view.block.stroke({ color: stroke, width: isHint ? 5 : 2 });
        view.block.position.set(x, y);

        view.value.text = digit.value ?? "";
        view.value.style.fill = digit.status === "pending" ? (isLight ? 0x667085 : 0xa7b5c9) : isLight ? 0x1d2a3f : 0xffffff;
        view.value.position.set(x + CELL_W / 2, y + CELL_H / 2 - 3);
        view.value.anchor.set(0.5);

        view.label.text = digit.carry ? `进位 ${digit.carry}` : (digit.label ?? "");
        view.label.style.fill = digit.carry ? 0xf97316 : isLight ? 0x667085 : 0xa7b5c9;
        view.label.position.set(x + CELL_W / 2, y + CELL_H + 8);
        view.label.anchor.set(0.5);
      });
    });

    viewsRef.current.forEach((view, id) => {
      const exists = state.rows.some((row) => row.some((digit) => digit.id === id));
      if (!exists) {
        app.stage.removeChild(view.block, view.value, view.label);
        viewsRef.current.delete(id);
      }
    });

    const activeRects = Array.from(activeDigits)
      .map((id) => {
        for (let r = 0; r < state.rows.length; r += 1) {
          const digit = state.rows[r].find((d) => d.id === id);
          if (digit) {
            const col = state.rows[r].indexOf(digit);
            return { x: layout(col), y: 18 + r * ROW_H, width: CELL_W, height: CELL_H };
          }
        }
        return null;
      })
      .filter((rect): rect is { x: number; y: number; width: number; height: number } => Boolean(rect));
    drawGlow(glowRef.current, activeRects, isLight ? COLOR_GLOW_LIGHT : COLOR_GLOW, 4, 12);
    if (glowRef.current.parent !== app.stage) app.stage.addChild(glowRef.current);

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.block.position.x,
        y: view.block.position.y,
        setPosition: (x: number, y: number) => view.block.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [activeDigits, appRef, currentStep.kind, feedback?.tone, layout, settings.theme, stageReady, state.rows, state.rowLabels]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const totalCols = Math.max(1, maxCols + 1);
  const filled = state.rows[2]?.filter((digit) => digit.status === "result").length ?? 0;
  const formula = state.meta?.["算式"] ?? "";

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "先按位倒序存好两个数。";
    if (currentStep.kind === "sum") return currentStep.message;
    if (currentStep.kind === "write") return currentStep.message;
    return "完成！结果从高位到低位读出来。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "sum") return <span>点一下当前要计算的一列，看个位开始进位。</span>;
    if (currentStep.kind === "complete") return <strong>每一位都算好了，进位一路传到最高位！</strong>;
    return <span>从个位开始，一位一位往上算。</span>;
  })();

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="位数组交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: totalCols, current: filled + 1, label: `已算 ${filled} 位 · ${formula}` }}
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
        currentStep.kind === "sum" && state.activeDigits && state.activeDigits.length > 0 ? (
          <div className="rich-graph-choice" aria-label="当前步骤操作">
            <span>计算：</span>
            <div>
              {state.activeDigits.slice(0, 2).map((id) => {
                const row = state.rows.find((r) => r.some((d) => d.id === id));
                const digit = row?.find((d) => d.id === id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => engine.resolveAction({ type: "select", target: id })}
                    disabled={isResolving || isPlaying}
                  >
                    {digit?.value ?? "?"}（{digit?.label ?? "?"}位）
                  </button>
                );
              })}
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="pixi-canvas-mount" ref={canvasMountRef} />
      {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}

      {interactionsEnabled &&
        currentStep.activeTargets.map((targetId) => {
          const row = state.rows.find((r) => r.some((d) => d.id === targetId));
          const digit = row?.find((d) => d.id === targetId);
          if (!digit || !row) return null;
          const col = row.indexOf(digit);
          const x = layout(col);
          const y = 18 + state.rows.indexOf(row) * ROW_H;
          return (
            <button
              type="button"
              key={targetId}
              className="rich-num-hit-target"
              aria-label={`计算 ${digit.value}（${digit.label ?? "?"}位）`}
              onClick={() => engine.resolveAction({ type: "select", target: targetId })}
              style={{
                width: `${CELL_W}px`,
                height: `${CELL_H}px`,
                left: `${x}px`,
                top: `${y}px`,
              }}
            />
          );
        })}
    </RichLessonFrame>
  );
}
