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
  retry: "再试一次，看清提示再操作。",
  success: "做对了，继续！",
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
  const expectedAction = currentStep.expectedAction;
  const isSelectStep = expectedAction?.type === "select";
  // 是否期望"把一张卡向右换位/移位"：以 spec 的 expectedAction 为准，而不是用"左>右"的值启发式
  // （值启发式只对冒泡正确，插入排序的移位步左卡小于右卡也要移位，启发式会误判为 keep）。
  // 序列渲染器只约定 swap/keep/select 三种用户动作：swap=拖 target 那张卡越过另一张卡换位，
  // select=点 target 那张卡，keep=不动。以 expectedAction 判定"这一步是否要换位"。
  const shouldSwap = expectedAction?.type === "swap";
  // 本次要操作的对象：spec 的 expectedAction.target 指向"要操作的那张卡"（swap=要拖的卡，
  // select=要点的卡）；没给 target 或 target 不在活动卡里则默认 activeIndices[0]，
  // 再无则退回第一张卡（保证任何 compare 步都能点，没有死区）。
  const interactionTargetId = useMemo(() => {
    if (expectedAction?.target && activeIndices.some((index) => items[index]?.id === expectedAction.target)) {
      return expectedAction.target;
    }
    if (activeIndices[0] != null && items[activeIndices[0]]) return items[activeIndices[0]].id;
    return items[0]?.id;
  }, [activeIndices, expectedAction?.target, items]);
  const interactionIndex = interactionTargetId ? items.findIndex((item) => item.id === interactionTargetId) : -1;
  const expectsShift = isSelectStep || shouldSwap;

  const draw = useCallback(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;

    const interactionEnabled = !isResolving && !isPlaying;
    const hintTargetId = feedback?.tone === "retry"
      ? expectsShift
        ? interactionTargetId ?? null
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
  }, [appRef, currentStep.kind, currentStep.state, expectsShift, feedback?.tone, interactionTargetId, items, settings.theme, shouldSwap, stageReady]);

  useEffect(() => {
    draw();
  }, [draw, currentStep, isPlaying, isResolving, feedback, stageReady]);

  const resolveDrag = useCallback(
    (itemId: string, releaseClientX: number) => {
      const stageRect = canvasMountRef.current?.getBoundingClientRect();
      const releaseX = releaseClientX - (stageRect?.left ?? 0);
      const targetIndex = items.findIndex((item) => item.id === itemId);
      const otherIndex = activeIndices.find((index) => index !== targetIndex);
      if (targetIndex < 0 || otherIndex == null) return;
      const targetPos = targetsRef.current.get(itemId);
      const otherPos = targetsRef.current.get(items[otherIndex]?.id ?? "");
      if (!targetPos || !otherPos) return;
      const midpoint = (targetPos.x + otherPos.x) / 2;
      // 成功条件：被拖的卡越过中点，朝另一张卡的方向移动（冒泡拖左卡向右、插入拖新牌向左都能成立）。
      const crossed = targetIndex < otherIndex ? releaseX > midpoint : releaseX < midpoint;
      const expected = currentStep.expectedAction;
      const view = viewsRef.current.get(itemId);
      if (view) {
        pendingDropPositionRef.current = { id: itemId, x: view.container.x, y: view.container.y };
      }
      if (expected?.type === "keep") {
        engine.resolveAction({ type: "keep" });
      } else if (crossed) {
        engine.resolveAction({ type: "drag", source: itemId, target: items[otherIndex]?.id ?? "" });
      } else {
        // 未跨过也宽容视为交换（避免短距离拖拽被判失败后无路可走）
        engine.resolveAction({ type: "swap", target: itemId });
      }
    },
    [activeIndices, canvasMountRef, currentStep.expectedAction, engine, items],
  );

  const beginDrag = useCallback(
    (itemId: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (currentStep.kind !== "compare" || activeIndices.length !== 2 || isResolving || isPlaying) return;
      if (isSelectStep) return; // select 步骤用点击完成，不进入拖拽，避免抢占 click
      if (itemId !== interactionTargetId) return; // 只允许拖"要操作的那张卡"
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
    [activeIndices, currentStep.kind, interactionTargetId, isPlaying, isResolving, isSelectStep],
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

  // 提示文案以 spec 每步 message 为准（Agent 生成 spec 时按渲染器写好动作化短文案），
  // 模板不再硬编码冒泡语义，避免插入排序等其它序列题显示错误的提示。
  const prompt = (() => {
    if (feedback) return feedback.message;
    if (isPlaying) return "正在自动演示，随时可以暂停接管。";
    return currentStep.message || "继续操作。";
  })();

  const promptTone = feedback ? feedback.tone : currentStep.kind === "complete" ? "success" : "neutral";

  const feedbackNode = (() => {
    if (feedback) {
      return <strong className={`rich-feedback-${feedback.tone}`}>{feedback.message}</strong>;
    }
    if (isPlaying) return <span>正在自动演示，你也可以随时暂停并自己操作。</span>;
    if (currentStep.kind === "complete") return <strong>全部排好啦！</strong>;
    return <span>{currentStep.message || "按提示操作。"}</span>;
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
          !currentStep.expectedAction ? (
            // 纯展示的 compare 步（如插入排序"抽牌"）：没有需要判断的动作，点柱体或此按钮继续
            <div className="rich-seq-choice" aria-label="当前步骤操作">
              <span>看清这一步，点一下继续。</span>
              <div>
                <button
                  type="button"
                  onClick={engine.stepForward}
                  disabled={isResolving || isPlaying}
                >
                  继续
                </button>
              </div>
            </div>
          ) : isSelectStep ? (
            <div className="rich-seq-choice" aria-label="当前步骤操作">
              <span>点击提示的数字完成这一步。</span>
            </div>
          ) : (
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
                  onClick={() =>
                    engine.resolveAction({
                      type: "swap",
                      target: interactionTargetId ?? items[activeIndices[0]].id,
                    })
                  }
                  disabled={isResolving || isPlaying}
                >
                  {interactionIndex === activeIndices[0] ? "交换左边" : "交换"}
                </button>
              </div>
            </div>
          )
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
        interactionIndex >= 0 &&
        items[interactionIndex] && (
          <button
            type="button"
            className={`rich-seq-hit-target ${draggingItemId ? "dragging" : ""}`}
            aria-label={`${isSelectStep ? "点击" : "拖动"}数字 ${items[interactionIndex].value}`}
            onPointerDown={(event) => beginDrag(items[interactionIndex].id, event)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={(event) => {
              // 无 expectedAction 的 compare 步（如插入排序"抽牌"）：点一下即确认继续，避免死区
              if (!expectedAction) {
                engine.stepForward();
                return;
              }
              // select 步骤：点击命中区即完成动作（Agent 生成的消息是"点它右移"）
              if (isSelectStep) {
                engine.resolveAction({ type: "select", target: items[interactionIndex].id });
                return;
              }
              if (event.detail === 0) {
                if (shouldSwap) {
                  engine.resolveAction({ type: "swap", target: items[interactionIndex].id });
                } else {
                  engine.resolveAction({ type: "keep" });
                }
              }
            }}
            style={{
              width: `${hitTargetLayout.barWidth + 14}px`,
              height: `${barHeightFor(items[interactionIndex], items, stageSize) + 14}px`,
              left: `${hitTargetLayout.startX + interactionIndex * (hitTargetLayout.barWidth + hitTargetLayout.gap) - (hitTargetLayout.barWidth + 14) / 2}px`,
              top: `${hitTargetLayout.floorY - barHeightFor(items[interactionIndex], items, stageSize) - 7}px`,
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
