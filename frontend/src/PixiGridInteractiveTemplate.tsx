import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { GridCell, GridState, InteractionSpec } from "./interactionSpec";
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

type PixiGridInteractiveTemplateProps = {
  spec: InteractionSpec<GridState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type CellView = {
  block: Graphics;
  value: Text;
};

const MESSAGES = {
  retry: "再想想，先点当前要扩展的格子。",
  success: "做对了，继续扩散。",
};

const GAP = 5;

function cellLayout(
  cells: GridCell[],
  cols: number,
  width: number,
  height: number,
): { size: number; positions: Map<string, { x: number; y: number }> } {
  const rows = cells.length > 0 ? Math.ceil(cells.length / cols) : 0;
  const size = Math.max(
    26,
    Math.min(52, (width - GAP * (cols - 1) - 30) / cols, (height - GAP * (rows - 1) - 40) / rows),
  );
  const gridW = cols * size + (cols - 1) * GAP;
  const gridH = rows * size + (rows - 1) * GAP;
  const originX = (width - gridW) / 2;
  const originY = (height - gridH) / 2;
  const positions = new Map<string, { x: number; y: number }>();
  cells.forEach((cell) => {
    positions.set(cell.id, {
      x: originX + cell.col * (size + GAP),
      y: originY + cell.row * (size + GAP),
    });
  });
  return { size, positions };
}

export default function PixiGridInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiGridInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["enqueue", "expand"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, CellView>());
  const glowRef = useRef<Graphics>(new Graphics());

  const state = currentStep.state;
  const activeTargets = useMemo(() => new Set(currentStep.activeTargets), [currentStep.activeTargets]);
  const queueSet = useMemo(() => new Set(state.cells.filter((c) => c.status === "queued").map((c) => c.id)), [state.cells]);

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;
    const { width, height } = app.screen;
    const { size, positions } = cellLayout(state.cells, state.cols, width, height);

    state.cells.forEach((cell) => {
      let view = viewsRef.current.get(cell.id);
      if (!view) {
        const block = new Graphics();
        const value = makeLabel("", 15, 0xffffff);
        app.stage.addChild(block);
        app.stage.addChild(value);
        view = { block, value };
        viewsRef.current.set(cell.id, view);
      }
      const pos = positions.get(cell.id);
      if (!pos) return;

      const isActive = activeTargets.has(cell.id);
      const status = cell.status;
      const isHint = feedback?.tone === "retry" && isActive;

      let fill = isLight ? 0xffffff : 0x16213a;
      let stroke = isLight ? 0xd9e0ea : 0x33445c;
      if (cell.passable === false) {
        fill = isLight ? 0x64748b : 0x1f2937;
        stroke = isLight ? 0x475569 : 0x374151;
      } else if (status === "source") {
        fill = COLOR_COMPARE;
        stroke = COLOR_COMPARE_STROKE;
      } else if (status === "queued") {
        fill = COLOR_DEFAULT;
        stroke = COLOR_DEFAULT_STROKE;
      } else if (status === "visited") {
        fill = COLOR_SORTED;
        stroke = COLOR_SORTED_STROKE;
      } else if (status === "active" || isActive) {
        fill = COLOR_SWAP;
        stroke = COLOR_SWAP_STROKE;
      }

      view.block.clear();
      view.block.roundRect(0, 0, size, size, 7);
      view.block.fill(fill);
      view.block.stroke({ color: stroke, width: isHint ? 5 : 2 });
      view.block.position.set(pos.x, pos.y);

      view.value.text = cell.value ?? "";
      view.value.style.fill =
        status === "queued" || cell.passable === false ? 0xffffff : isLight ? 0x1d2a3f : 0xffffff;
      view.value.position.set(pos.x + size / 2, pos.y + size / 2);
      view.value.anchor.set(0.5);
    });

    viewsRef.current.forEach((view, id) => {
      if (!state.cells.some((cell) => cell.id === id)) {
        app.stage.removeChild(view.block, view.value);
        viewsRef.current.delete(id);
      }
    });

    const activeRects = state.cells
      .filter((cell) => activeTargets.has(cell.id))
      .map((cell) => {
        const pos = positions.get(cell.id);
        return pos ? { x: pos.x, y: pos.y, width: size, height: size } : null;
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
  }, [activeTargets, appRef, currentStep.kind, feedback?.tone, settings.theme, stageReady, state.cells, state.cols]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const queueIds = state.cells.filter((c) => c.status === "queued").map((c) => c.id);
  const maxDist = useMemo(() => {
    let max = 0;
    for (const cell of state.cells) {
      const value = Number(cell.value);
      if (Number.isFinite(value) && value > max) max = value;
    }
    return max;
  }, [state.cells]);
  const activeDist = state.activeCell ? Number(state.cells.find((c) => c.id === state.activeCell)?.value ?? 0) : 0;

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "先看网格：深色是墙，不能走。";
    if (currentStep.kind === "visit") return "给起点设置距离 0。";
    if (currentStep.kind === "dequeue") return currentStep.message;
    if (currentStep.kind === "expand") return currentStep.message;
    if (currentStep.kind === "enqueue") return currentStep.message;
    return "完成！所有可走格子都填上了距离。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "expand") return <span>点一下要访问的格子，距离加 1。</span>;
    if (currentStep.kind === "complete") return <strong>所有可走格子都填上距离了！</strong>;
    return <span>跟着队列一层层向外扩散。</span>;
  })();

  const layout = stageSize.width > 0 ? cellLayout(state.cells, state.cols, stageSize.width, stageSize.height) : null;

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="网格交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: Math.max(1, maxDist + 1), current: Math.max(1, activeDist + 1), label: `第 ${Math.max(1, activeDist + 1)} 层 · 队列 ${queueIds.length}` }}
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
        <>
          <div className="rich-graph-queue" aria-label="当前队列">
            <span className="rich-graph-queue-title">队列</span>
            {queueIds.length === 0 ? (
              <span className="rich-graph-queue-empty">空</span>
            ) : (
              queueIds.map((id) => {
                const cell = state.cells.find((c) => c.id === id);
                return <span key={id} className="rich-graph-queue-chip">{cell ? `(${cell.row},${cell.col})` : id}</span>;
              })
            )}
          </div>

          {currentStep.kind === "expand" && currentStep.activeTargets.length > 0 && (
            <div className="rich-graph-choice" aria-label="当前步骤操作">
              <span>接下来访问：</span>
              <div>
                {currentStep.activeTargets.map((id) => {
                  const cell = state.cells.find((c) => c.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engine.resolveAction({ type: "select", target: id })}
                      disabled={isResolving || isPlaying}
                    >
                      访问 ({cell?.row},{cell?.col})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      }
    >
      <div className="pixi-canvas-mount" ref={canvasMountRef} />
      {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}

      {layout &&
        interactionsEnabled &&
        state.cells
          .filter((cell) => activeTargets.has(cell.id))
          .map((cell) => {
            const pos = layout.positions.get(cell.id);
            if (!pos) return null;
            return (
              <button
                type="button"
                key={cell.id}
                className="rich-grid-hit-target"
                aria-label={`访问 (${cell.row},${cell.col})`}
                onClick={() => engine.resolveAction({ type: "select", target: cell.id })}
                style={{
                  width: `${layout.size}px`,
                  height: `${layout.size}px`,
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                }}
              />
            );
          })}
    </RichLessonFrame>
  );
}
