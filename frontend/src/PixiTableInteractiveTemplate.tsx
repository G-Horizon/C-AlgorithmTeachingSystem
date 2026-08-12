import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { InteractionSpec, TableCell, TableState } from "./interactionSpec";
import { usePixiStage } from "./pixiStage";
import { useStepEngine } from "./stepEngine";
import RichLessonFrame from "./RichLessonFrame";
import {
  COLOR_COMPARE_STROKE,
  COLOR_DEFAULT,
  COLOR_DEFAULT_STROKE,
  COLOR_GLOW,
  COLOR_GLOW_LIGHT,
  COLOR_SOURCE,
  COLOR_SOURCE_STROKE,
  COLOR_SORTED,
  COLOR_SORTED_STROKE,
  COLOR_SWAP,
  COLOR_SWAP_STROKE,
  drawGlow,
  makeLabel,
  playBounce,
} from "./pixiFx";
import { useAppSettings } from "./ThemeContext";

type PixiTableInteractiveTemplateProps = {
  spec: InteractionSpec<TableState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type CellView = {
  bg: Graphics;
  label: Text;
  value: Text;
};

const MESSAGES = {
  retry: "再想想，先点当前要填的格子。",
  success: "做对了，状态已记录。",
};

type CellLayout = { x: number; y: number; width: number; height: number };

const CELL_GAP = 8;
const HEADER_H = 26;
const PAD = 14;
const ARROW_MS = 380;

export default function PixiTableInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiTableInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["fill", "answer"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, CellView>());
  const glowRef = useRef<Graphics>(new Graphics());
  const arrowGRef = useRef<Graphics | null>(null);

  const state = currentStep.state;
  const cols = state.grid[0]?.length ?? 0;
  const rows = state.grid.length;
  const sourceSet = useMemo(() => new Set(state.sources ?? []), [state.sources]);
  const activeCellId = state.activeCell;

  const layoutFor = useCallback((): CellLayout[] | null => {
    if (stageSize.width === 0 || stageSize.height === 0 || cols === 0 || rows === 0) return null;
    const usableW = stageSize.width - PAD * 2;
    const usableH = stageSize.height - PAD * 2 - HEADER_H;
    const cellW = (usableW - CELL_GAP * (cols - 1)) / cols;
    const cellH = (usableH - CELL_GAP * (rows - 1)) / rows;
    const originX = (stageSize.width - (cellW * cols + CELL_GAP * (cols - 1))) / 2;
    const originY = PAD + HEADER_H + (usableH - (cellH * rows + CELL_GAP * (rows - 1))) / 2;
    const layouts: CellLayout[] = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        layouts.push({
          x: originX + c * (cellW + CELL_GAP),
          y: originY + r * (cellH + CELL_GAP),
          width: cellW,
          height: cellH,
        });
      }
    }
    return layouts;
  }, [cols, rows, stageSize.height, stageSize.width]);

  const layouts = layoutFor();

  const drawArrows = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady || !layouts) return;
    const isLight = settings.theme === "light";

    let arrowG = arrowGRef.current;
    if (!arrowG) {
      arrowG = new Graphics();
      arrowGRef.current = arrowG;
      app.stage.addChild(arrowG);
    }
    arrowG.clear();
    arrowG.zIndex = 1;

    if (!activeCellId || !sourceSet.size) return;
    const activeLayout = state.grid
      .flat()
      .find((cell) => cell.id === activeCellId)
      ?.id;
    if (!activeLayout) return;
    const cellById = new Map(state.grid.flat().map((cell) => [cell.id, cell]));
    const activeIndex = state.grid.flat().findIndex((cell) => cell.id === activeCellId);
    const target = layouts[activeIndex];
    if (!target) return;

    const stroke = isLight ? 0x16a34a : 0x6fe0b5;
    const start = Date.now();
    const tickerFn = () => {
      const progress = Math.min(1, (Date.now() - start) / ARROW_MS);
      arrowG.clear();
      let idx = 0;
      for (const sourceId of state.sources ?? []) {
        const sourceIndex = state.grid.flat().findIndex((cell) => cell.id === sourceId);
        const source = layouts[sourceIndex];
        if (!source) continue;
        const sx = source.x + source.width / 2;
        const sy = source.y + source.height / 2;
        const tx = target.x + target.width / 2;
        const ty = target.y + target.height / 2;
        const cx = (sx + tx) / 2;
        const cy = Math.min(sy, ty) - 34;
        arrowG.moveTo(sx, sy);
        arrowG.quadraticCurveTo(cx, cy, sx + (tx - sx) * progress, sy + (ty - sy) * progress);
        arrowG.stroke({ color: stroke, width: 2.5, alpha: 0.9 });
        // 箭头
        if (progress >= 1) {
          const ang = Math.atan2(ty - sy, tx - sx);
          const ax = tx - Math.cos(ang) * 10;
          const ay = ty - Math.sin(ang) * 10;
          arrowG.moveTo(ax - Math.cos(ang - 0.4) * 7, ay - Math.sin(ang - 0.4) * 7);
          arrowG.lineTo(tx, ty);
          arrowG.lineTo(ax - Math.cos(ang + 0.4) * 7, ay - Math.sin(ang + 0.4) * 7);
          arrowG.stroke({ color: stroke, width: 2.5, alpha: 0.9 });
        }
        idx += 1;
      }
      if (progress < 1) {
        requestAnimationFrame(tickerFn);
      }
    };
    requestAnimationFrame(tickerFn);
  }, [activeCellId, appRef, layouts, settings.theme, sourceSet, stageReady, state.grid, state.sources]);

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;

    if (!layouts) return;
    const cells = state.grid.flat();

    cells.forEach((cell, index) => {
      let view = viewsRef.current.get(cell.id);
      if (!view) {
        const bg = new Graphics();
        const label = makeLabel(cell.label, 11, isLight ? 0x1d2a3f : 0xffffff);
        const value = makeLabel(cell.value ?? "?", 20, isLight ? 0x1d2a3f : 0xffffff);
        app.stage.addChild(bg);
        app.stage.addChild(label);
        app.stage.addChild(value);
        view = { bg, label, value };
        viewsRef.current.set(cell.id, view);
      }

      const layout = layouts[index];
      const isSource = sourceSet.has(cell.id);
      const isActive = cell.id === activeCellId;
      const computed = cell.status === "computed" || cell.status === "answer";
      const isHint = feedback?.tone === "retry" && isActive;

      let fill = COLOR_DEFAULT;
      let stroke = COLOR_DEFAULT_STROKE;
      let dash = false;
      if (computed) {
        fill = COLOR_SORTED;
        stroke = COLOR_SORTED_STROKE;
      }
      if (isSource) {
        fill = COLOR_SOURCE;
        stroke = COLOR_SOURCE_STROKE;
      }
      if (isActive) {
        fill = COLOR_SWAP;
        stroke = COLOR_SWAP_STROKE;
      }
      if (!computed && !isSource && !isActive) {
        dash = true;
        fill = isLight ? 0xf3f7fc : 0x111c2d;
        stroke = isLight ? 0xd9e0ea : 0x33445c;
      }

      view.bg.clear();
      view.bg.roundRect(0, 0, layout.width, layout.height, 10);
      view.bg.fill(fill);
      view.bg.stroke({ color: stroke, width: isHint ? 5 : 2, alpha: 1 });
      view.bg.position.set(layout.x, layout.y);

      view.label.text = cell.label;
      view.label.style.fill = isLight ? 0x1d2a3f : 0xffffff;
      view.label.position.set(layout.x + layout.width / 2, layout.y + layout.height - 12);
      view.label.anchor.set(0.5);

      view.value.text = cell.value ?? "?";
      view.value.style.fill = isLight ? 0x1d2a3f : 0xffffff;
      view.value.position.set(layout.x + layout.width / 2, layout.y + layout.height / 2 - 2);
      view.value.anchor.set(0.5);
    });

    viewsRef.current.forEach((view, id) => {
      if (!cells.some((cell) => cell.id === id)) {
        app.stage.removeChild(view.bg, view.label, view.value);
        viewsRef.current.delete(id);
      }
    });

    const activeRect = activeCellId
      ? (() => {
          const index = cells.findIndex((cell) => cell.id === activeCellId);
          const layout = layouts[index];
          return layout
            ? { x: layout.x, y: layout.y, width: layout.width, height: layout.height }
            : null;
        })()
      : null;
    if (activeRect) {
      drawGlow(glowRef.current, [activeRect], isLight ? COLOR_GLOW_LIGHT : COLOR_GLOW, 4, 12);
    }
    if (glowRef.current.parent !== app.stage) app.stage.addChild(glowRef.current);

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.bg.position.x,
        y: view.bg.position.y,
        setPosition: (x: number, y: number) => view.bg.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [activeCellId, appRef, currentStep.kind, feedback?.tone, layouts, settings.theme, sourceSet, stageReady, state.grid]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  useEffect(() => {
    if (layouts) {
      const t = window.setTimeout(drawArrows, 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [drawArrows, layouts, activeCellId, sourceSet]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const totalCells = Math.max(1, cols);
  const activeIndex = activeCellId ? state.grid.flat().findIndex((cell) => cell.id === activeCellId) : -1;
  const currentFill = activeIndex >= 0 ? activeIndex + 1 : 1;
  const answer = typeof state.meta?.["答案"] === "number" ? (state.meta["答案"] as number) : null;

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "先准备好数组 f。";
    if (currentStep.kind === "init") return currentStep.message;
    if (currentStep.kind === "fill") return currentStep.message;
    if (currentStep.kind === "answer") return currentStep.message;
    return "完成！表格填满，答案出来了。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "fill") return <span>点一下要填的格子，来源两个格子的数相加。</span>;
    if (currentStep.kind === "complete") return <strong>表格填满，答案出来了！</strong>;
    return <span>按顺序填表，观察状态如何从左往右推。</span>;
  })();

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="表格交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{
        total: totalCells,
        current: currentFill,
        label: `填到 ${activeCellId ?? "起点"}${answer !== null ? ` · 答案 ${answer}` : ""}`,
      }}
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
        activeCellId && currentStep.expectedAction ? (
          <div className="rich-table-choice" aria-label="当前步骤操作">
            <span>
              填 {cellLabelById(state, activeCellId)}：
              <button
                type="button"
                onClick={() => engine.resolveAction({ type: "select", target: activeCellId })}
                disabled={isResolving || isPlaying}
              >
                填好
              </button>
            </span>
          </div>
        ) : undefined
      }
    >
      <div className="pixi-canvas-mount" ref={canvasMountRef} />
      {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}

      {state.colHeaders && (
        <div className="rich-table-headers" aria-hidden="true">
          {state.colHeaders.map((header, index) => (
            <span key={header + index} className="rich-table-colhead">{header}</span>
          ))}
        </div>
      )}

      {layouts &&
        interactionsEnabled &&
        state.grid.flat().map((cell, index) => {
          const layout = layouts[index];
          return (
            <button
              type="button"
              key={cell.id}
              className={`rich-table-hit-target ${cell.id === activeCellId ? "target" : ""}`}
              aria-label={`填 ${cell.label}`}
              onClick={() => engine.resolveAction({ type: "select", target: cell.id })}
              style={{
                width: `${layout.width}px`,
                height: `${layout.height}px`,
                left: `${layout.x}px`,
                top: `${layout.y}px`,
              }}
            />
          );
        })}
    </RichLessonFrame>
  );
}

function cellLabelById(state: TableState, id: string): string {
  const cell = state.grid.flat().find((item) => item.id === id);
  return cell?.label ?? id;
}
