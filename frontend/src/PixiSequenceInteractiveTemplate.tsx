import { Shuffle } from "lucide-react";
import { Container, Graphics, Text } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { InteractionSpec, SequenceItem, SequenceState } from "./interactionSpec";
import { usePixiStage } from "./pixiStage";
import { useStepEngine } from "./stepEngine";
import RichLessonFrame from "./RichLessonFrame";
import {
  COLOR_COMPARE,
  COLOR_COMPARE_STROKE,
  COLOR_DEFAULT,
  COLOR_DEFAULT_STROKE,
  COLOR_HINT,
  COLOR_SORTED,
  COLOR_SORTED_STROKE,
  COLOR_SWAP,
  COLOR_SWAP_STROKE,
  drawGlow,
  makeLabel,
  playBounce,
  runTweens,
  type Tween,
} from "./pixiFx";
import { useAppSettings } from "./ThemeContext";

type PixiSequenceInteractiveTemplateProps = {
  spec: InteractionSpec<SequenceState>;
  /** 换数据时用新数值重建 spec(可选);不提供则隐藏换数据入口 */
  regenerateSpec?: (values: readonly number[]) => InteractionSpec<SequenceState>;
  onComplete?: () => void;
  codeDefaultOpen?: boolean;
};

type ItemView = {
  container: Container;
  bar: Graphics;
  valueLabel: Text;
};

type DragState = {
  id: string;
  pointerId: number;
  startClientX: number;
  originX: number;
  originY: number;
};

type StageLayout = {
  barWidth: number;
  gap: number;
  startX: number;
  floorY: number;
};

const MESSAGES = {
  retry: "再试一次：把左边更大的数拖过去，或点交换。",
  success: "对，大数向右冒泡！",
};

function getStageLayout(width: number, height: number, itemCount: number): StageLayout {
  const usableWidth = Math.max(240, width - 72);
  const gap = Math.min(24, usableWidth / itemCount / 4);
  const barWidth = Math.min(96, (usableWidth - gap * (itemCount - 1)) / itemCount);
  const totalWidth = barWidth * itemCount + gap * (itemCount - 1);
  return {
    barWidth,
    gap,
    startX: (width - totalWidth) / 2 + barWidth / 2,
    floorY: Math.max(250, height - 58),
  };
}

function colorForItem(state: SequenceState, stepKind: string, index: number) {
  const active = (state.activeIndices ?? []).includes(index);
  // 右侧已排序区（冒泡/选择，sortedFrom）或左侧已排序区（插入，sortedTo）都可着色。
  const sortedFrom = state.sortedFrom ?? state.items.length;
  const sortedTo = state.sortedTo ?? 0;
  const isSorted = index >= sortedFrom || index < sortedTo || stepKind === "complete";
  if (stepKind === "swap" && active) return { fill: COLOR_SWAP, stroke: COLOR_SWAP_STROKE };
  if (stepKind === "compare" && active) return { fill: COLOR_COMPARE, stroke: COLOR_COMPARE_STROKE };
  if (isSorted) return { fill: COLOR_SORTED, stroke: COLOR_SORTED_STROKE };
  return { fill: COLOR_DEFAULT, stroke: COLOR_DEFAULT_STROKE };
}

function shuffleValues(values: readonly number[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function barHeightFor(item: SequenceItem, items: SequenceItem[], stageSize: { width: number; height: number }) {
  const maxValue = Math.max(1, ...items.map((entry) => entry.value));
  return 48 + (item.value / maxValue) * (Math.min(176, stageSize.height - 175) - 48);
}

export default function PixiSequenceInteractiveTemplate({
  spec,
  regenerateSpec,
  onComplete,
  codeDefaultOpen,
}: PixiSequenceInteractiveTemplateProps) {
  const { settings } = useAppSettings();
  const { canvasMountRef, appRef, stageSize, stageReady } = usePixiStage();
  const [activeSpec, setActiveSpec] = useState<InteractionSpec<SequenceState>>(spec);
  const [resetToken, setResetToken] = useState(0);
  const [customInput, setCustomInput] = useState(
    spec.steps[0]?.state.items.map((item) => item.value).join(", ") ?? "",
  );
  const [inputError, setInputError] = useState("");
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);

  const engine = useStepEngine(activeSpec, MESSAGES, ["swap", "pass"], onComplete, resetToken);
  const { stepIndex, currentStep, isPlaying, isResolving, feedback, speedDelay, setSpeedDelay } = engine;

  const viewsRef = useRef(new Map<string, ItemView>());
  const targetsRef = useRef(new Map<string, { x: number; y: number }>());
  const dragStateRef = useRef<DragState | null>(null);
  const tweensRef = useRef<Tween[]>([]);
  const prevPositionsRef = useRef(new Map<string, { x: number; y: number }>());
  const pendingDropPositionRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const glowRef = useRef<Graphics>(new Graphics());
  const pointerLayerRef = useRef<Container>(new Container());

  const items = currentStep.state.items;
  const activeIndices = currentStep.state.activeIndices ?? [];
  const shouldSwap = useMemo(() => {
    if (currentStep.kind !== "compare" || activeIndices.length !== 2) return false;
    const left = items[activeIndices[0]];
    const right = items[activeIndices[1]];
    return Boolean(left && right && left.value > right.value);
  }, [activeIndices, currentStep.kind, items]);

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;

    const interactionEnabled = !isResolving && !isPlaying;
    const hintTargetId = feedback?.tone === "retry"
      ? shouldSwap
        ? items[activeIndices[0]]?.id ?? null
        : null
      : null;

    drawBars(
      app,
      currentStep.kind,
      currentStep.state,
      viewsRef.current,
      targetsRef.current,
      interactionEnabled,
      hintTargetId,
      tweensRef.current,
      prevPositionsRef.current,
      pendingDropPositionRef.current,
      glowRef.current,
      isLight,
    );

    // 多角色指针游标(二分 low/high、双指针 i/j 等)
    drawPointers(app, currentStep.state, pointerLayerRef.current, isLight);

    if (currentStep.kind === "complete") {
      const bounceItems = Array.from(viewsRef.current.entries()).map(([id, view]) => ({
        id,
        x: view.container.x,
        y: view.container.y,
        setPosition: (x: number, y: number) => view.container.position.set(x, y),
      }));
      playBounce(app, bounceItems);
    }
  }, [appRef, currentStep.kind, currentStep.state, feedback?.tone, items, settings.theme, shouldSwap, stageReady]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, isPlaying, isResolving, feedback, stageReady]);

  const resolveDrag = useCallback(
    (itemId: string, releaseClientX: number) => {
      const stageRect = canvasMountRef.current?.getBoundingClientRect();
      const releaseX = releaseClientX - (stageRect?.left ?? 0);
      const leftTarget = targetsRef.current.get(items[activeIndices[0]]?.id ?? "");
      const rightTarget = targetsRef.current.get(items[activeIndices[1]]?.id ?? "");
      const crossedToRight =
        itemId === items[activeIndices[0]]?.id &&
        leftTarget &&
        rightTarget &&
        releaseX > (leftTarget.x + rightTarget.x) / 2;

      if (shouldSwap && crossedToRight) {
        const view = viewsRef.current.get(itemId);
        if (view) {
          pendingDropPositionRef.current = { id: itemId, x: view.container.x, y: view.container.y };
        }
        engine.resolveAction({ type: "drag", source: itemId, target: items[activeIndices[1]]?.id ?? "" });
      } else {
        engine.resolveAction({ type: shouldSwap ? "swap" : "keep", target: shouldSwap ? itemId : undefined });
      }
    },
    [activeIndices, canvasMountRef, engine, items, shouldSwap],
  );

  const beginDrag = useCallback(
    (itemId: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (currentStep.kind !== "compare" || activeIndices.length !== 2 || isResolving || isPlaying) return;
      if (itemId !== items[activeIndices[0]]?.id) return;
      const view = viewsRef.current.get(itemId);
      if (!view) return;
      dragStateRef.current = {
        id: itemId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        originX: view.container.x,
        originY: view.container.y,
      };
      setDraggingItemId(itemId);
      view.container.scale.set(1.12);
      view.container.alpha = 1;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [activeIndices, currentStep.kind, isPlaying, isResolving, items],
  );

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const view = viewsRef.current.get(drag.id);
    if (!view) return;
    view.container.x = drag.originX + (event.clientX - drag.startClientX);
  }, []);

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      setDraggingItemId(null);
      const view = viewsRef.current.get(drag.id);
      if (view) {
        view.container.scale.set(1);
        view.container.alpha = 1;
      }
      resolveDrag(drag.id, event.clientX);
    },
    [resolveDrag],
  );

  const applyCustomValues = () => {
    const parsed = customInput
      .split(/[\s,，、]+/)
      .filter(Boolean)
      .map((part) => Number(part));
    if (parsed.length < 2 || parsed.length > 8) {
      setInputError("请输入 2～8 个数字。");
      return;
    }
    if (parsed.some((value) => !Number.isInteger(value) || value < 1 || value > 99)) {
      setInputError("每个数字都需要是 1～99 之间的整数。");
      return;
    }
    if (!regenerateSpec) return;
    setInputError("");
    setActiveSpec(regenerateSpec(parsed));
    setCustomInput(parsed.join(", "));
    setResetToken((current) => current + 1);
  };

  const shuffle = () => {
    if (!regenerateSpec) return;
    const baseValues = spec.steps[0]?.state.items.map((item) => item.value) ?? [];
    const next = shuffleValues(baseValues);
    setActiveSpec(regenerateSpec(next));
    setCustomInput(next.join(", "));
    setResetToken((current) => current + 1);
  };

  const maxPass = useMemo(() => {
    let max = 1;
    for (const step of activeSpec.steps) {
      const pass = step.state.meta?.["第"];
      if (typeof pass === "number" && pass > max) max = pass;
    }
    return max;
  }, [activeSpec.steps]);
  const currentPass = typeof currentStep.state.meta?.["第"] === "number" ? (currentStep.state.meta["第"] as number) : 1;
  const comparisons = typeof currentStep.state.meta?.["比较"] === "number" ? (currentStep.state.meta["比较"] as number) : 0;

  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    if (currentStep.kind === "ready") return "把最大的数字推到最右边！";
    if (currentStep.kind === "compare" && activeIndices.length === 2) {
      return shouldSwap ? "左边大，把它拖到右边去！" : "这一对已经排好了。";
    }
    if (currentStep.kind === "swap") return "大数向右走一格！";
    if (currentStep.kind === "pass") return "最大的数找到位置啦！";
    return "太棒了！全部从小到大排好啦！";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (isPlaying) return <span>正在自动演示，你也可以随时暂停并自己拖。</span>;
    if (currentStep.kind === "compare") return <span>先看左边这两个数：谁更大？</span>;
    if (currentStep.kind === "pass") return <span>最右边的数已经排好，下一轮不用再动它。</span>;
    if (currentStep.kind === "complete") return <strong>你亲手让所有数字从小到大排好了！</strong>;
    return <span>准备好了吗？按"观看演示"或动手试试。</span>;
  })();

  const hitTargetLayout = stageSize.width > 0
    ? getStageLayout(stageSize.width, stageSize.height, items.length)
    : null;

  return (
    <RichLessonFrame
      title={spec.title}
      eyebrow="序列交互模板 · PixiJS"
      prompt={prompt}
      promptTone={promptTone}
      rounds={{ total: maxPass, current: currentPass, label: `第 ${currentPass} 轮 · 比较 ${comparisons} 次` }}
      isPlaying={isPlaying}
      onPrevious={stepIndex > 0 ? engine.stepBack : undefined}
      onNext={stepIndex < activeSpec.steps.length - 1 ? engine.stepForward : undefined}
      onToggleDemo={currentStep.kind === "ready" ? engine.stepForward : engine.toggleDemo}
      playLabel={currentStep.kind === "ready" ? "开始操作" : undefined}
      onReset={engine.reset}
      feedback={feedbackNode}
      code={activeSpec.code}
      activeCodeLine={currentStep.codeLine}
      speedDelay={speedDelay}
      setSpeedDelay={setSpeedDelay}
      codeDefaultOpen={codeDefaultOpen}
      belowStage={
        currentStep.kind === "compare" && activeIndices.length === 2 ? (
          <div className="rich-seq-choice" aria-label="当前步骤操作">
            <span>当前比较：{items[activeIndices[0]].value} 和 {items[activeIndices[1]].value}</span>
            <div>
              <button
                type="button"
                onClick={() => engine.resolveAction({ type: "keep" })}
                disabled={isResolving || isPlaying}
              >
                保持不动
              </button>
              <button
                type="button"
                onClick={() => engine.resolveAction({ type: "swap", target: items[activeIndices[0]].id })}
                disabled={isResolving || isPlaying}
              >
                交换左边
              </button>
            </div>
          </div>
        ) : undefined
      }
      headerActions={
        regenerateSpec ? (
          <button type="button" onClick={shuffle}>
            <Shuffle size={18} />
            换一组
          </button>
        ) : undefined
      }
      settingsPanel={
        regenerateSpec ? (
          <label className="rich-lab-custom-input">
            <span>换一组数字（2～8 个）</span>
            <input
              aria-label="自定义排序数字"
              value={customInput}
              onChange={(event) => setCustomInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") applyCustomValues();
              }}
              placeholder="例如：58, 24, 76"
            />
            <button type="button" onClick={applyCustomValues}>
              应用
            </button>
            {inputError && <span className="rich-lab-input-error">{inputError}</span>}
          </label>
        ) : undefined
      }
    >
      <div className="pixi-canvas-mount" ref={canvasMountRef} />
      {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}

      {hitTargetLayout &&
        !isPlaying &&
        !isResolving &&
        currentStep.kind === "compare" &&
        activeIndices.length === 2 &&
        items[activeIndices[0]] && (
          <button
            type="button"
            className={`rich-seq-hit-target ${draggingItemId ? "dragging" : ""}`}
            aria-label={`拖动数字 ${items[activeIndices[0]].value}`}
            onPointerDown={(event) => beginDrag(items[activeIndices[0]].id, event)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={(event) => {
              if (event.detail === 0) {
                if (shouldSwap) {
                  engine.resolveAction({ type: "swap", target: items[activeIndices[0]].id });
                } else {
                  engine.resolveAction({ type: "keep" });
                }
              }
            }}
            style={{
              width: `${hitTargetLayout.barWidth + 14}px`,
              height: `${barHeightFor(items[activeIndices[0]], items, stageSize) + 14}px`,
              left: `${hitTargetLayout.startX + activeIndices[0] * (hitTargetLayout.barWidth + hitTargetLayout.gap) - (hitTargetLayout.barWidth + 14) / 2}px`,
              top: `${hitTargetLayout.floorY - barHeightFor(items[activeIndices[0]], items, stageSize) - 7}px`,
            }}
          />
        )}
    </RichLessonFrame>
  );
}

function drawBars(
  app: import("pixi.js").Application,
  stepKind: string,
  state: SequenceState,
  views: Map<string, ItemView>,
  targets: Map<string, { x: number; y: number }>,
  interactionEnabled: boolean,
  hintTargetId: string | null,
  tweens: Tween[],
  prevPositions: Map<string, { x: number; y: number }>,
  pendingDropPosition: { id: string; x: number; y: number } | null,
  glow: Graphics,
  isLight: boolean,
) {
  const { width, height } = app.screen;
  const layout = getStageLayout(width, height, state.items.length);
  const stageMaxValue = Math.max(...state.items.map((item) => item.value));
  const positions = state.items.map((item, index) => {
    const barHeight = 48 + (item.value / stageMaxValue) * (Math.min(176, height - 175) - 48);
    const x = layout.startX + index * (layout.barWidth + layout.gap);
    const y = layout.floorY - barHeight / 2;
    return { x, y, barHeight };
  });

  tweens.length = 0;

  state.items.forEach((item, index) => {
    let view = views.get(item.id);
    if (!view) {
      const container = new Container();
      const bar = new Graphics();
      const valueLabel = makeLabel(String(item.value), 24, isLight ? 0x1d2a3f : 0xffffff);
      container.addChild(bar);
      container.addChild(valueLabel);
      app.stage.addChild(container);
      view = { container, bar, valueLabel };
      views.set(item.id, view);
    }

    const pos = positions[index];
    const colors = colorForItem(state, stepKind, index);
    const prev = prevPositions.get(item.id);
    const preservedDropPosition =
      pendingDropPosition?.id === item.id && stepKind === "compare" && !interactionEnabled
        ? pendingDropPosition
        : null;

    view.bar.clear();
    view.bar.roundRect(-layout.barWidth / 2, -pos.barHeight / 2, layout.barWidth, pos.barHeight, 12);
    view.bar.fill(colors.fill);
    view.bar.stroke({ color: colors.stroke, width: 3 });

    view.valueLabel.text = String(item.value);
    view.valueLabel.style.fill = isLight ? 0x1d2a3f : 0xffffff;
    view.valueLabel.x = -view.valueLabel.width / 2;
    view.valueLabel.y = -pos.barHeight / 2 - 30;

    view.container.alpha = interactionEnabled ? 1 : 0.82;
    view.container.scale.set(1);

    const isActive = stepKind === "compare" && (state.activeIndices ?? []).includes(index) && interactionEnabled;

    if (preservedDropPosition) {
      view.container.x = preservedDropPosition.x;
      view.container.y = preservedDropPosition.y;
    } else if (prev) {
      const moved = Math.abs(prev.x - pos.x) > 1 || Math.abs(prev.y - pos.y) > 1;
      if (moved && stepKind === "swap") {
        tweens.push({
          view: {
            x: prev.x,
            y: prev.y,
            setPosition: (x: number, y: number) => view.container.position.set(x, y),
          },
          fromX: prev.x,
          toX: pos.x,
          fromY: prev.y,
          toY: pos.y,
          elapsed: 0,
          duration: 420,
        });
        view.container.x = prev.x;
        view.container.y = prev.y;
      } else {
        view.container.x = pos.x;
        view.container.y = pos.y;
      }
    } else {
      view.container.x = pos.x;
      view.container.y = pos.y;
    }

    if (isActive) {
      view.container.scale.set(1.06);
    }

    targets.set(item.id, { x: pos.x, y: pos.y - pos.barHeight / 2 });
    prevPositions.set(item.id, preservedDropPosition ?? { x: pos.x, y: pos.y });
  });

  views.forEach((view, id) => {
    if (!state.items.some((item) => item.id === id)) {
      app.stage.removeChild(view.container);
      views.delete(id);
      prevPositions.delete(id);
    }
  });

  const compareRects = positions
    .map((pos, index) =>
      stepKind === "compare" && (state.activeIndices ?? []).includes(index)
        ? { x: pos.x - layout.barWidth / 2, y: pos.y - pos.barHeight / 2, width: layout.barWidth, height: pos.barHeight }
        : null,
    )
    .filter((rect): rect is { x: number; y: number; width: number; height: number } => Boolean(rect));
  drawGlow(glow, compareRects, isLight ? 0x1d4ed8 : 0xffffff, 5, 16);

  if (stepKind === "compare" && interactionEnabled && hintTargetId) {
    const index = state.items.findIndex((item) => item.id === hintTargetId);
    if (index >= 0 && (state.activeIndices ?? []).includes(index)) {
      const pos = positions[index];
      drawGlow(
        glow,
        [{ x: pos.x - layout.barWidth / 2, y: pos.y - pos.barHeight / 2, width: layout.barWidth, height: pos.barHeight }],
        COLOR_HINT,
        7,
        18,
        0.95,
      );
    }
  }

  if (glow.parent !== app.stage) {
    app.stage.addChild(glow);
  }

  runTweens(app, tweens);
}

function drawPointers(
  app: import("pixi.js").Application,
  state: SequenceState,
  layer: Container,
  isLight: boolean,
) {
  layer.removeChildren(0, layer.children.length).forEach((child) => child.destroy());
  if (!state.pointers || state.pointers.length === 0) return;
  if (layer.parent !== app.stage) app.stage.addChild(layer);

  const layout = getStageLayout(app.screen.width, app.screen.height, state.items.length);
  const maxValue = Math.max(...state.items.map((item) => item.value));
  for (const pointer of state.pointers) {
    const index = state.items.findIndex((item) => item.id === pointer.targetId);
    if (index < 0) continue;
    const item = state.items[index];
    const barHeight = 48 + (item.value / maxValue) * (Math.min(176, app.screen.height - 175) - 48);
    const x = layout.startX + index * (layout.barWidth + layout.gap);
    const topY = layout.floorY - barHeight - 26;
    const color = parseInt(pointer.color?.replace("#", "") ?? "f97316", 16);

    const tri = new Graphics();
    tri.moveTo(x - 8, topY + 10);
    tri.lineTo(x + 8, topY + 10);
    tri.lineTo(x, topY);
    tri.closePath();
    tri.fill(color);

    const label = makeLabel(pointer.label, 13, color);
    label.position.set(x + 10, topY - 6);
    label.anchor.set(0, 0.5);

    layer.addChild(tri, label);
  }
}
