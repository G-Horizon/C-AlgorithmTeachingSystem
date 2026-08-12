import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { GraphNode, GraphState, InteractionSpec } from "./interactionSpec";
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
  COLOR_VISITED,
  COLOR_VISITED_STROKE,
  drawGlow,
  makeLabel,
  playBounce,
} from "./pixiFx";
import { useAppSettings } from "./ThemeContext";

type PixiGraphInteractiveTemplateProps = {
  spec: InteractionSpec<GraphState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type NodeView = {
  circle: Graphics;
  label: Text;
  dist: Text;
};

const MESSAGES = {
  retry: "再想想，先点当前扩散到的邻居。",
  success: "做对了，继续扩散。",
};

type Layout = { x: number; y: number; r: number };

function toLayout(node: GraphNode, width: number, height: number, radius: number): Layout {
  const pad = Math.max(28, radius + 10);
  const x = pad + (node.x / 100) * (width - pad * 2);
  const y = pad + (node.y / 100) * (height - pad * 2);
  return { x, y, r: radius };
}

export default function PixiGraphInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiGraphInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["enqueue", "expand"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, NodeView>());
  const glowRef = useRef<Graphics>(new Graphics());
  const edgeGRef = useRef<Graphics | null>(null);

  const state = currentStep.state;
  const nodeById = useMemo(() => new Map(state.nodes.map((node) => [node.id, node])), [state.nodes]);
  const activeTargets = useMemo(() => new Set(currentStep.activeTargets), [currentStep.activeTargets]);
  const queueSet = useMemo(() => new Set(state.queue), [state.queue]);

  const radius = 22;

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;

    const { width, height } = app.screen;

    // 边
    const edges = new Set<string>();
    let edgeG = edgeGRef.current;
    if (!edgeG) {
      edgeG = new Graphics();
      edgeGRef.current = edgeG;
    }
    edgeG.clear();
    for (const node of state.nodes) {
      for (const neighbor of node.neighbors) {
        const key = node.id < neighbor ? `${node.id}|${neighbor}` : `${neighbor}|${node.id}`;
        if (edges.has(key)) continue;
        edges.add(key);
        const from = toLayout(node, width, height, radius);
        const to = toLayout(nodeById.get(neighbor) ?? node, width, height, radius);
        edgeG.moveTo(from.x, from.y);
        edgeG.lineTo(to.x, to.y);
      }
    }
    edgeG.stroke({ color: isLight ? 0x9db1c8 : 0x41536c, width: 2 });
    if (edgeG.parent !== app.stage) app.stage.addChild(edgeG);
    edgeG.zIndex = 0;

    // 节点
    state.nodes.forEach((node) => {
      let view = viewsRef.current.get(node.id);
      if (!view) {
        const circle = new Graphics();
        const label = makeLabel(node.label, 16, 0xffffff);
        const dist = makeLabel("?", 13, isLight ? 0x1d2a3f : 0xffffff);
        app.stage.addChild(circle);
        app.stage.addChild(label);
        app.stage.addChild(dist);
        view = { circle, label, dist };
        viewsRef.current.set(node.id, view);
      }

      const pos = toLayout(node, width, height, radius);
      const visited = typeof node.dist === "number" && node.dist >= 0;
      const inQueue = queueSet.has(node.id);
      const isActive = activeTargets.has(node.id);
      const isHint = feedback?.tone === "retry" && isActive;

      let fill = COLOR_DEFAULT;
      let stroke = COLOR_DEFAULT_STROKE;
      if (visited) {
        fill = COLOR_VISITED;
        stroke = COLOR_VISITED_STROKE;
      }
      if (inQueue) {
        fill = COLOR_DEFAULT;
        stroke = COLOR_COMPARE_STROKE;
      }
      if (isActive) {
        fill = COLOR_SOURCE;
        stroke = COLOR_SOURCE_STROKE;
      }

      view.circle.clear();
      view.circle.circle(0, 0, radius);
      view.circle.fill(fill);
      view.circle.stroke({ color: stroke, width: isHint ? 5 : 3 });
      view.circle.position.set(pos.x, pos.y);

      view.label.text = node.label;
      view.label.style.fill = visited ? 0xffffff : isLight ? 0x1d2a3f : 0xffffff;
      view.label.position.set(pos.x, pos.y);
      view.label.anchor.set(0.5);

      view.dist.text = typeof node.dist === "number" ? String(node.dist) : "?";
      view.dist.style.fill = visited ? 0xbbf7d0 : isLight ? 0x1d2a3f : 0xffffff;
      view.dist.position.set(pos.x, pos.y - radius - 12);
      view.dist.anchor.set(0.5);
    });

    viewsRef.current.forEach((view, id) => {
      if (!state.nodes.some((node) => node.id === id)) {
        app.stage.removeChild(view.circle, view.label, view.dist);
        viewsRef.current.delete(id);
      }
    });

    // 目标脉冲光晕
    const activeRects = state.nodes
      .filter((node) => activeTargets.has(node.id))
      .map((node) => {
        const pos = toLayout(node, width, height, radius);
        return { x: pos.x - radius, y: pos.y - radius, width: radius * 2, height: radius * 2 };
      });
    drawGlow(glowRef.current, activeRects, isLight ? COLOR_GLOW_LIGHT : COLOR_GLOW, 6, radius + 6);

    if (feedback?.tone === "retry") {
      const hintNode = state.nodes.find((node) => activeTargets.has(node.id));
      if (hintNode) {
        const pos = toLayout(hintNode, width, height, radius);
        drawGlow(
          glowRef.current,
          [{ x: pos.x - radius, y: pos.y - radius, width: radius * 2, height: radius * 2 }],
          0xf97316,
          8,
          radius + 8,
          0.95,
        );
      }
    }

    if (glowRef.current.parent !== app.stage) app.stage.addChild(glowRef.current);

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.circle.position.x,
        y: view.circle.position.y,
        setPosition: (x: number, y: number) => view.circle.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [activeTargets, appRef, currentStep.kind, feedback?.tone, nodeById, queueSet, settings.theme, stageReady, state.nodes]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const totalLayers = useMemo(() => {
    let max = 1;
    for (const step of spec.steps) {
      const layer = step.state.meta?.["层"];
      if (typeof layer === "number" && layer > max) max = layer;
    }
    return max;
  }, [spec.steps]);
  const currentLayer = typeof currentStep.state.meta?.["层"] === "number" ? (currentStep.state.meta["层"] as number) : 1;

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "先给所有点设好距离 -1。";
    if (currentStep.kind === "visit") return "给起点设置距离 0。";
    if (currentStep.kind === "enqueue") return currentStep.message;
    if (currentStep.kind === "dequeue") return currentStep.message;
    if (currentStep.kind === "expand") return currentStep.message;
    return "完成！所有可达点都已访问。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "expand") return <span>点一下要访问的邻居，距离加 1。</span>;
    if (currentStep.kind === "complete") return <strong>全部访问完成，距离都填好了！</strong>;
    return <span>按顺序访问节点，观察距离一层层扩散。</span>;
  })();

  const renderNodes = stageSize.width > 0;

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="图交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: totalLayers, current: currentLayer, label: `第 ${currentLayer} 层 · 队列 ${state.queue.length}` }}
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
            {state.queue.length === 0 ? (
              <span className="rich-graph-queue-empty">空</span>
            ) : (
              state.queue.map((id) => {
                const node = nodeById.get(id);
                return <span key={id} className="rich-graph-queue-chip">{node?.label ?? id}</span>;
              })
            )}
          </div>

          {currentStep.kind === "expand" && currentStep.activeTargets.length > 0 && (
            <div className="rich-graph-choice" aria-label="当前步骤操作">
              <span>接下来访问：</span>
              <div>
                {currentStep.activeTargets.map((id) => {
                  const node = nodeById.get(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engine.resolveAction({ type: "select", target: id })}
                      disabled={isResolving || isPlaying}
                    >
                      访问 {node?.label ?? id}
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

      {renderNodes &&
        interactionsEnabled &&
        state.nodes.map((node) => {
          const pos = toLayout(node, stageSize.width, stageSize.height, radius);
          return (
            <button
              type="button"
              key={node.id}
              className={`rich-graph-hit-target ${activeTargets.has(node.id) ? "target" : ""}`}
              aria-label={`访问节点 ${node.label}`}
              onClick={() => engine.resolveAction({ type: "select", target: node.id })}
              style={{
                width: `${radius * 2}px`,
                height: `${radius * 2}px`,
                left: `${pos.x - radius}px`,
                top: `${pos.y - radius}px`,
                borderRadius: "50%",
              }}
            />
          );
        })}
    </RichLessonFrame>
  );
}
