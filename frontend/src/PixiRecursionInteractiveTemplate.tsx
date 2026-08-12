import { Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { InteractionSpec, RecursionNode, RecursionState } from "./interactionSpec";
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
  COLOR_VISITED,
  COLOR_VISITED_STROKE,
  drawGlow,
  makeLabel,
  playBounce,
} from "./pixiFx";
import { useAppSettings } from "./ThemeContext";

type PixiRecursionInteractiveTemplateProps = {
  spec: InteractionSpec<RecursionState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type NodeView = {
  block: Graphics;
  label: Text;
  value: Text;
};

const MESSAGES = {
  retry: "再想想，先点当前要压入的调用。",
  success: "做对了，继续压栈。",
};

const NODE_W = 76;
const NODE_H = 42;
const STACK_W = 84;
const STACK_H = 30;

function treeLayout(
  nodes: RecursionNode[],
  maxDepth: number,
  treeW: number,
  topY: number,
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  const byDepth = new Map<number, RecursionNode[]>();
  for (const node of nodes) {
    const list = byDepth.get(node.depth) ?? [];
    list.push(node);
    byDepth.set(node.depth, list);
  }
  const rowH = Math.max(54, Math.min(84, topY + 40));
  for (let depth = 0; depth <= maxDepth; depth += 1) {
    const row = byDepth.get(depth) ?? [];
    const spacing = row.length > 1 ? Math.min(24, (treeW - row.length * NODE_W) / (row.length + 1)) : 0;
    const rowWidth = row.length * NODE_W + (row.length - 1) * spacing;
    const startX = (treeW - rowWidth) / 2;
    row.forEach((node, index) => {
      result.set(node.id, {
        x: startX + index * (NODE_W + spacing),
        y: topY + depth * rowH,
      });
    });
  }
  return result;
}

export default function PixiRecursionInteractiveTemplate({
  spec,
  onComplete,
  codeDefaultOpen,
}: PixiRecursionInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const engine = useStepEngine(spec, MESSAGES, ["return", "call"], onComplete);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, NodeView>());
  const edgeGRef = useRef<Graphics>(new Graphics());
  const glowRef = useRef<Graphics>(new Graphics());
  const stackViewsRef = useRef(new Map<string, { block: Graphics; label: Text }>());

  const state = currentStep.state;
  const activeTargets = useMemo(() => new Set(currentStep.activeTargets), [currentStep.activeTargets]);
  const nodeById = useMemo(() => new Map(state.tree.map((node) => [node.id, node])), [state.tree]);
  const maxDepth = useMemo(() => state.tree.reduce((max, node) => Math.max(max, node.depth), 0), [state.tree]);

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;
    const { width, height } = app.screen;
    const treeW = width * 0.62;
    const layout = treeLayout(state.tree, maxDepth, treeW, 20);

    // 父子连线
    const edgeG = edgeGRef.current;
    edgeG.clear();
    for (const node of state.tree) {
      if (!node.parent) continue;
      const child = layout.get(node.id);
      const parent = layout.get(node.parent);
      if (!child || !parent) continue;
      edgeG.moveTo(parent.x + NODE_W / 2, parent.y + NODE_H);
      edgeG.lineTo(child.x + NODE_W / 2, child.y);
    }
    edgeG.stroke({ color: isLight ? 0x9db1c8 : 0x41536c, width: 2 });
    if (edgeG.parent !== app.stage) app.stage.addChild(edgeG);

    // 树节点
    state.tree.forEach((node) => {
      let view = viewsRef.current.get(node.id);
      if (!view) {
        const block = new Graphics();
        const label = makeLabel(node.label, 15, 0xffffff);
        const value = makeLabel("?", 12, 0xffffff);
        app.stage.addChild(block);
        app.stage.addChild(label);
        app.stage.addChild(value);
        view = { block, label, value };
        viewsRef.current.set(node.id, view);
      }
      const pos = layout.get(node.id);
      if (!pos) return;

      const status = node.status ?? "pending";
      const isActive = activeTargets.has(node.id);
      let fill = COLOR_DEFAULT;
      let stroke = COLOR_DEFAULT_STROKE;
      if (status === "active") {
        fill = COLOR_COMPARE;
        stroke = COLOR_COMPARE_STROKE;
      } else if (status === "expanded") {
        fill = COLOR_SWAP;
        stroke = COLOR_SWAP_STROKE;
      } else if (status === "done") {
        fill = COLOR_SORTED;
        stroke = COLOR_SORTED_STROKE;
      }

      view.block.clear();
      view.block.roundRect(0, 0, NODE_W, NODE_H, 10);
      view.block.fill(fill);
      view.block.stroke({ color: stroke, width: isActive ? 4 : 2 });
      view.block.position.set(pos.x, pos.y);

      view.label.text = node.label;
      view.label.style.fill = isLight ? 0x1d2a3f : 0xffffff;
      view.label.position.set(pos.x + NODE_W / 2, pos.y + NODE_H / 2 - 2);
      view.label.anchor.set(0.5);

      const ret = state.returnValues?.[node.id];
      view.value.text = ret ? `→ ${ret}` : "";
      view.value.style.fill = isLight ? 0x1d2a3f : 0xffffff;
      view.value.position.set(pos.x + NODE_W / 2, pos.y + NODE_H + 10);
      view.value.anchor.set(0.5);
    });

    viewsRef.current.forEach((view, id) => {
      if (!state.tree.some((node) => node.id === id)) {
        app.stage.removeChild(view.block, view.label, view.value);
        viewsRef.current.delete(id);
      }
    });

    // 目标光晕
    const activeRects = state.tree
      .filter((node) => activeTargets.has(node.id))
      .map((node) => {
        const pos = layout.get(node.id);
        return pos ? { x: pos.x, y: pos.y, width: NODE_W, height: NODE_H } : null;
      })
      .filter((rect): rect is { x: number; y: number; width: number; height: number } => Boolean(rect));
    drawGlow(glowRef.current, activeRects, isLight ? COLOR_GLOW_LIGHT : COLOR_GLOW, 5, 14);
    if (glowRef.current.parent !== app.stage) app.stage.addChild(glowRef.current);

    // 调用栈(右侧)
    const stackX = width * 0.62 + (width * 0.38 - STACK_W) / 2;
    const stackTopY = 30;
    state.stack.forEach((frameId, index) => {
      let view = stackViewsRef.current.get(frameId);
      if (!view) {
        const block = new Graphics();
        const label = makeLabel("", 12, 0xffffff);
        app.stage.addChild(block);
        app.stage.addChild(label);
        view = { block, label };
        stackViewsRef.current.set(frameId, view);
      }
      const y = stackTopY + index * (STACK_H + 8);
      const isTop = index === state.stack.length - 1;
      const node = nodeById.get(frameId);
      view.block.clear();
      view.block.roundRect(0, 0, STACK_W, STACK_H, 8);
      view.block.fill(isTop ? COLOR_COMPARE : isLight ? 0xf3f7fc : 0x111c2d);
      view.block.stroke({ color: isTop ? COLOR_COMPARE_STROKE : isLight ? 0xd9e0ea : 0x33445c, width: 2 });
      view.block.position.set(stackX, y);
      view.label.text = `sum(${node?.label.match(/\d+/)?.[0] ?? "?"})`;
      view.label.style.fill = isTop ? 0x1d2a3f : isLight ? 0x1d2a3f : 0xffffff;
      view.label.position.set(stackX + STACK_W / 2, y + STACK_H / 2);
      view.label.anchor.set(0.5);
    });

    stackViewsRef.current.forEach((view, id) => {
      if (!state.stack.includes(id)) {
        app.stage.removeChild(view.block, view.label);
        stackViewsRef.current.delete(id);
      }
    });

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.block.position.x,
        y: view.block.position.y,
        setPosition: (x: number, y: number) => view.block.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [activeTargets, appRef, currentStep.kind, maxDepth, nodeById, settings.theme, stageReady, state]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, feedback, isPlaying, isResolving, stageReady]);

  const interactionsEnabled = !isPlaying && !isResolving && Boolean(currentStep.expectedAction);
  const stackDepth = state.stack.length;
  const currentValue = state.meta?.["答案"];

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "准备调用 recursiveSum(4)。";
    if (currentStep.kind === "call") return "点一下当前要压入的调用栈帧。";
    if (currentStep.kind === "return") return currentStep.message;
    return "完成！调用栈清空，答案出来了。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (currentStep.kind === "call") return <span>点一下当前调用，观察栈帧压入。</span>;
    if (currentStep.kind === "return") return <span>最深层先返回，结果沿调用链逐层回传。</span>;
    if (currentStep.kind === "complete") return <strong>调用栈按后进先出弹出，答案出来了！</strong>;
    return <span>跟着调用栈走一遍递归。</span>;
  })();

  const treeLayoutMap = stageSize.width > 0 ? treeLayout(state.tree, maxDepth, stageSize.width * 0.62, 20) : null;

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="递归交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: Math.max(1, maxDepth + 1), current: stackDepth + 1, label: `第 ${stackDepth + 1} 层 · 栈 ${stackDepth} 帧` }}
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
        currentStep.kind === "call" && currentStep.activeTargets.length > 0 ? (
          <div className="rich-recursion-choice" aria-label="当前步骤操作">
            <span>压入：</span>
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
                    调用 {node?.label ?? id}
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

      {treeLayoutMap &&
        interactionsEnabled &&
        state.tree
          .filter((node) => activeTargets.has(node.id))
          .map((node) => {
            const pos = treeLayoutMap.get(node.id);
            if (!pos) return null;
            return (
              <button
                type="button"
                key={node.id}
                className="rich-recursion-hit-target"
                aria-label={`调用 ${node.label}`}
                onClick={() => engine.resolveAction({ type: "select", target: node.id })}
                style={{
                  width: `${NODE_W}px`,
                  height: `${NODE_H}px`,
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                }}
              />
            );
          })}
    </RichLessonFrame>
  );
}
