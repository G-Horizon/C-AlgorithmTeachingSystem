import {
  Code2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  Application,
  Container,
  Graphics,
  Text,
  type Ticker,
} from "pixi.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  BUBBLE_SORT_DEMO_VALUES,
} from "./bubbleSortShared";
import { useAppSettings } from "./ThemeContext";

type BubbleItem = {
  id: string;
  value: number;
};

type BubbleStepKind = "ready" | "compare" | "swap" | "pass" | "complete";

type BubbleStep = {
  kind: BubbleStepKind;
  items: BubbleItem[];
  activeIndices: number[];
  sortedFrom: number;
  pass: number;
  comparisons: number;
  swaps: number;
  codeLine: number;
};

type ItemView = {
  container: Container;
  bar: Graphics;
  valueLabel: Text;
};

type Feedback = {
  tone: "success" | "retry";
  message: string;
  hintTargetId?: string;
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

type MonacoCodeEditor = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

const CODE_LINES = [
  "for (int round = 0; round < n - 1; round++) {",
  "    bool changed = false;",
  "    for (int j = 0; j < n - 1 - round; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            changed = true;",
  "        }",
  "    }",
  "    if (!changed) break;",
  "}",
];

const SPEED_OPTIONS = [
  { label: "慢速", delay: 1100 },
  { label: "标准", delay: 720 },
  { label: "快速", delay: 380 },
];

// 儿童友好：每条提示 ≤ 20 字，动作化语言
const MESSAGES = {
  readyTitle: "把最大的数字推到最右边！",
  compareSwap: "左边大，把它拖到右边去！",
  compareKeep: "这一对已经排好了。",
  swap: "大数向右走一格！",
  pass: "最大的数找到位置啦！",
  complete: "太棒了！全部从小到大排好啦！",
  retrySwap: "再试一次：把左边更大的数拖过去。",
  retryKeep: "它们已经排好了，不用动。",
  successSwap: "对，大数向右冒泡！",
  successKeep: "判断正确，继续下一对！",
  demoPlaying: "正在自动演示，随时可以暂停接管。",
  readyAction: "开始",
};

// 与课程视频同一套语义色（theme.py 十六进制转 0x）
const BAR_DEFAULT = 0x38bdf8;
const BAR_DEFAULT_STROKE = 0xbae6fd;
const BAR_COMPARE = 0xeab308;
const BAR_COMPARE_STROKE = 0xfde68a;
const BAR_SWAP = 0xf97316;
const BAR_SWAP_STROKE = 0xfdba74;
const BAR_SORTED = 0x16a34a;
const BAR_SORTED_STROKE = 0xbbf7d0;
const HINT_STROKE = 0xf97316;
const MUTED_COLOR = 0xcbd5e1;

function cloneItems(items: BubbleItem[]) {
  return items.map((item) => ({ ...item }));
}

function createItems(values: readonly number[]) {
  return values.map((value, index) => ({
    id: `bubble-v2-item-${index}`,
    value,
  }));
}

function generateRandomValues() {
  const count = 5;
  return Array.from({ length: count }, () => 10 + Math.floor(Math.random() * 89));
}

function buildBubbleSteps(initialItems: BubbleItem[]): BubbleStep[] {
  const items = cloneItems(initialItems);
  const steps: BubbleStep[] = [];

  let comparisons = 0;
  let swaps = 0;

  for (let round = 0; round < items.length - 1; round += 1) {
    let changed = false;

    for (let index = 0; index < items.length - 1 - round; index += 1) {
      comparisons += 1;
      const left = items[index];
      const right = items[index + 1];

      steps.push({
        kind: "compare",
        items: cloneItems(items),
        activeIndices: [index, index + 1],
        sortedFrom: items.length - round,
        pass: round + 1,
        comparisons,
        swaps,
        codeLine: 4,
      });

      if (left.value > right.value) {
        [items[index], items[index + 1]] = [items[index + 1], items[index]];
        swaps += 1;
        changed = true;
        steps.push({
          kind: "swap",
          items: cloneItems(items),
          activeIndices: [index, index + 1],
          sortedFrom: items.length - round,
          pass: round + 1,
          comparisons,
          swaps,
          codeLine: 5,
        });
      }
    }

    steps.push({
      kind: "pass",
      items: cloneItems(items),
      activeIndices: [],
      sortedFrom: items.length - 1 - round,
      pass: round + 1,
      comparisons,
      swaps,
      codeLine: changed ? 1 : 9,
    });

    if (!changed) {
      break;
    }
  }

  steps.push({
    kind: "complete",
    items: cloneItems(items),
    activeIndices: [],
    sortedFrom: 0,
    pass: Math.max(1, steps[steps.length - 1]?.pass ?? 1),
    comparisons,
    swaps,
    codeLine: 9,
  });

  return steps;
}

function colorForItem(step: BubbleStep, index: number) {
  const isActive = step.activeIndices.includes(index);
  const isSorted = index >= step.sortedFrom || step.kind === "complete";

  if (step.kind === "swap" && isActive) {
    return { fill: BAR_SWAP, stroke: BAR_SWAP_STROKE };
  }
  if (step.kind === "compare" && isActive) {
    return { fill: BAR_COMPARE, stroke: BAR_COMPARE_STROKE };
  }
  if (isSorted) {
    return { fill: BAR_SORTED, stroke: BAR_SORTED_STROKE };
  }
  return { fill: BAR_DEFAULT, stroke: BAR_DEFAULT_STROKE };
}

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

type Tween = {
  view: ItemView;
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
  elapsed: number;
  duration: number;
};

function drawStage(
  app: Application,
  step: BubbleStep,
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
  const layout = getStageLayout(width, height, step.items.length);
  const stageMaxValue = Math.max(...step.items.map((item) => item.value));
  const positions = step.items.map((item, index) => {
    const barHeight = 48 + (item.value / stageMaxValue) * (Math.min(176, height - 175) - 48);
    const x = layout.startX + index * (layout.barWidth + layout.gap);
    const y = layout.floorY - barHeight / 2;
    return { x, y, barHeight };
  });

  tweens.length = 0;

  step.items.forEach((item, index) => {
    let view = views.get(item.id);
    if (!view) {
      const container = new Container();
      const bar = new Graphics();
      const valueLabel = new Text(String(item.value), {
        fontFamily: "Microsoft YaHei",
        fontSize: 24,
        fontWeight: "bold",
        fill: 0xffffff,
      });
      container.addChild(bar);
      container.addChild(valueLabel);
      app.stage.addChild(container);
      view = { container, bar, valueLabel };
      views.set(item.id, view);
    }

    const pos = positions[index];
    const colors = colorForItem(step, index);
    const prev = prevPositions.get(item.id);
    const preservedDropPosition =
      pendingDropPosition?.id === item.id &&
      step.kind === "compare" &&
      !interactionEnabled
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

    const isActive =
      step.kind === "compare" && step.activeIndices.includes(index) && interactionEnabled;

    if (preservedDropPosition) {
      view.container.x = preservedDropPosition.x;
      view.container.y = preservedDropPosition.y;
    } else if (prev) {
      const moved = Math.abs(prev.x - pos.x) > 1 || Math.abs(prev.y - pos.y) > 1;
      if (moved && step.kind === "swap") {
        tweens.push({
          view,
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
    prevPositions.set(
      item.id,
      preservedDropPosition ?? { x: pos.x, y: pos.y },
    );
  });

  views.forEach((view, id) => {
    const exists = step.items.some((item) => item.id === id);
    if (!exists) {
      app.stage.removeChild(view.container);
      views.delete(id);
      prevPositions.delete(id);
    }
  });

  glow.clear();
  const now = Date.now() / 240;
  const glowAlpha = 0.3 + 0.22 * Math.sin(now * 2.6);

  if (
    step.kind === "compare" &&
    interactionEnabled &&
    step.activeIndices.length === 2
  ) {
    step.activeIndices.forEach((index) => {
      const pos = positions[index];
      const barHeight = pos.barHeight;
      glow.roundRect(
        pos.x - layout.barWidth / 2 - 5,
        pos.y - barHeight / 2 - 5,
        layout.barWidth + 10,
        barHeight + 10,
        16,
      );
      glow.stroke({ color: isLight ? 0x1d4ed8 : 0xffffff, width: 3, alpha: glowAlpha });
    });
  }

  if (step.kind === "compare" && interactionEnabled && hintTargetId) {
    const index = step.items.findIndex((item) => item.id === hintTargetId);
    if (index >= 0 && step.activeIndices.includes(index)) {
      const pos = positions[index];
      const barHeight = pos.barHeight;
      glow.roundRect(
        pos.x - layout.barWidth / 2 - 7,
        pos.y - barHeight / 2 - 7,
        layout.barWidth + 14,
        barHeight + 14,
        18,
      );
      glow.stroke({ color: HINT_STROKE, width: 5, alpha: 0.95 });
    }
  }

  if (glow.parent !== app.stage) {
    app.stage.addChild(glow);
  }

  const tickerFn = (ticker: Ticker) => {
    const dt = ticker.deltaMS;
    let done = true;
    for (const tween of tweens) {
      tween.elapsed += dt;
      const progress = Math.min(1, tween.elapsed / tween.duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      tween.view.container.x = tween.fromX + (tween.toX - tween.fromX) * eased;
      tween.view.container.y = tween.fromY + (tween.toY - tween.fromY) * eased;
      if (progress < 1) {
        done = false;
      }
    }
    if (done) {
      tweens.length = 0;
      app.ticker.remove(tickerFn);
    }
  };
  if (tweens.length > 0) {
    app.ticker.add(tickerFn);
  }

  if (step.kind === "complete") {
    const originals = new Map<string, number>();
    views.forEach((view, id) => originals.set(id, view.container.y));
    const startTime = Date.now();
    const bounceFn = () => {
      const elapsed = Date.now() - startTime;
      if (elapsed > 1500) {
        app.ticker.remove(bounceFn);
        views.forEach((view, id) => {
          const origin = originals.get(id);
          if (origin !== undefined) {
            view.container.y = origin;
          }
        });
        return;
      }
      let itemIndex = 0;
      views.forEach((view, id) => {
        const origin = originals.get(id);
        if (origin === undefined) {
          return;
        }
        const offset = Math.abs(Math.sin(elapsed / 90 + itemIndex * 0.7)) * 14;
        view.container.y = origin - offset;
        itemIndex += 1;
      });
    };
    app.ticker.add(bounceFn);
  }
}

type InteractiveBubbleSortV2Props = {
  initialValues?: readonly number[];
  onComplete?: () => void;
};

export default function InteractiveBubbleSortV2({
  initialValues = BUBBLE_SORT_DEMO_VALUES,
  onComplete,
}: InteractiveBubbleSortV2Props) {
  const { settings } = useAppSettings();
  const [initialItems, setInitialItems] = useState<BubbleItem[]>(() =>
    createItems(initialValues),
  );
  const [customInput, setCustomInput] = useState(initialValues.join(", "));
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const defaultSpeedDelay = settings.demoSpeed === "slow" ? 1100 : settings.demoSpeed === "fast" ? 380 : 720;
  const [speedDelay, setSpeedDelay] = useState(defaultSpeedDelay);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [codeOpen, setCodeOpen] = useState(true);
  const [inputError, setInputError] = useState("");
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [stageReady, setStageReady] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const viewsRef = useRef(new Map<string, ItemView>());
  const targetsRef = useRef(new Map<string, { x: number; y: number }>());
  const timersRef = useRef<number[]>([]);
  const dragStateRef = useRef<DragState | null>(null);
  const tweensRef = useRef<Tween[]>([]);
  const prevPositionsRef = useRef(new Map<string, { x: number; y: number }>());
  const pendingDropPositionRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const glowRef = useRef<Graphics>(new Graphics());
  const codeEditorRef = useRef<MonacoCodeEditor | null>(null);
  const codeMonacoRef = useRef<MonacoApi | null>(null);
  const codeDecorationIdsRef = useRef<string[]>([]);
  const [codeEditorMounted, setCodeEditorMounted] = useState(false);
  const [codeEditorHeight, setCodeEditorHeight] = useState(() => CODE_LINES.length * 18 + 18);
  const codeContentSizeDisposableRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    setSpeedDelay(defaultSpeedDelay);
  }, [defaultSpeedDelay]);

  const steps = useMemo(() => buildBubbleSteps(initialItems), [initialItems]);
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];
  const activePair = useMemo(
    () =>
      currentStep.kind === "compare"
        ? currentStep.activeIndices.map((index) => currentStep.items[index])
        : [],
    [currentStep],
  );

  const completedRef = useRef(false);
  useEffect(() => {
    if (currentStep.kind === "complete") {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    } else {
      completedRef.current = false;
    }
  }, [currentStep.kind, onComplete]);

  useEffect(() => {
    const host = canvasMountRef.current;
    if (!host) {
      return;
    }
    const app = new Application();
    appRef.current = app;
    let disposed = false;
    let initialized = false;

    const resize = () => {
      if (!initialized) {
        return;
      }
      const rect = host.getBoundingClientRect();
      const width = Math.max(300, rect.width);
      const height = Math.max(240, rect.height);
      app.renderer.resize(width, height);
      setStageSize({ width, height });
    };

    let resizeObserver: ResizeObserver | null = null;

    const init = async () => {
      await app.init({
        backgroundColor: settings.theme === "light" ? 0xf8faff : 0x0f172a,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, window.devicePixelRatio || 1),
      });
      if (disposed) {
        app.destroy();
        return;
      }
      if (!initialized) {
        host.appendChild(app.canvas);
        initialized = true;
        resize();
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        setStageReady(true);
      }
    };

    init();
    window.addEventListener("resize", resize);

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      viewsRef.current.clear();
      targetsRef.current.clear();
      if (initialized) {
        if (app.canvas.parentNode === host) {
          host.removeChild(app.canvas);
        }
        app.destroy();
      }
    };
  }, []);

  const clearResolutionTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const resetWithValues = useCallback(
    (values: number[]) => {
      clearResolutionTimers();
      const items = createItems(values);
      setInitialItems(items);
      setCustomInput(values.join(", "));
      setStepIndex(0);
      setIsPlaying(false);
      setIsResolving(false);
      setFeedback(null);
      setInputError("");
      dragStateRef.current = null;
      pendingDropPositionRef.current = null;
      setDraggingItemId(null);
    },
    [clearResolutionTimers],
  );

  const resetCurrent = useCallback(() => {
    clearResolutionTimers();
    setStepIndex(0);
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
    dragStateRef.current = null;
    setDraggingItemId(null);
  }, [clearResolutionTimers]);

  const resolveChoice = useCallback(
    (choice: "keep" | "item", itemId?: string) => {
      if (
        currentStep.kind !== "compare" ||
        activePair.length !== 2 ||
        isResolving ||
        isPlaying
      ) {
        return;
      }

      const shouldSwap = activePair[0].value > activePair[1].value;
      const isCorrect =
        choice === "keep"
          ? !shouldSwap
          : shouldSwap && itemId === activePair[0].id;

      if (!isCorrect) {
        clearResolutionTimers();
        setFeedback({
          tone: "retry",
          message: shouldSwap ? MESSAGES.retrySwap : MESSAGES.retryKeep,
          hintTargetId: shouldSwap ? activePair[0].id : undefined,
        });
        timersRef.current.push(
          window.setTimeout(() => setFeedback(null), 2000),
        );
        return;
      }

      setIsResolving(true);
      setFeedback({
        tone: "success",
        message: shouldSwap ? MESSAGES.successSwap : MESSAGES.successKeep,
      });

      if (steps[stepIndex + 1]?.kind === "swap") {
        timersRef.current.push(
          window.setTimeout(() => setStepIndex(stepIndex + 1), 180),
          window.setTimeout(() => {
            setStepIndex(Math.min(steps.length - 1, stepIndex + 2));
            setIsResolving(false);
            setFeedback(null);
          }, 900),
        );
      } else {
        timersRef.current.push(
          window.setTimeout(() => {
            setStepIndex(Math.min(steps.length - 1, stepIndex + 1));
            setIsResolving(false);
            setFeedback(null);
          }, 560),
        );
      }
    },
    [activePair, clearResolutionTimers, currentStep.kind, isPlaying, isResolving, stepIndex, steps],
  );

  const handleDrop = useCallback(
    (itemId: string, releaseClientX: number) => {
      if (currentStep.kind !== "compare" || activePair.length !== 2) {
        return;
      }

      const stageRect = canvasMountRef.current?.getBoundingClientRect();
      const releaseX = releaseClientX - (stageRect?.left ?? 0);
      const leftTarget = targetsRef.current.get(activePair[0].id);
      const rightTarget = targetsRef.current.get(activePair[1].id);
      const crossedToRight =
        itemId === activePair[0].id &&
        leftTarget &&
        rightTarget &&
        releaseX > (leftTarget.x + rightTarget.x) / 2;

      const shouldSwap = activePair[0].value > activePair[1].value;
      if (!shouldSwap || !crossedToRight) {
        clearResolutionTimers();
        setFeedback({
          tone: "retry",
          message: shouldSwap ? MESSAGES.retrySwap : MESSAGES.retryKeep,
          hintTargetId: shouldSwap ? activePair[0].id : undefined,
        });
        timersRef.current.push(
          window.setTimeout(() => setFeedback(null), 2000),
        );
        return;
      }

      if (crossedToRight) {
        const view = viewsRef.current.get(itemId);
        if (view) {
          pendingDropPositionRef.current = {
            id: itemId,
            x: view.container.x,
            y: view.container.y,
          };
        }
      }

      resolveChoice("item", itemId);
    },
    [activePair, currentStep.kind, resolveChoice],
  );

  const beginDrag = useCallback(
    (itemId: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (
        currentStep.kind !== "compare" ||
        activePair.length !== 2 ||
        isResolving ||
        isPlaying
      ) {
        return;
      }
      const index = currentStep.items.findIndex((item) => item.id === itemId);
      if (index !== currentStep.activeIndices[0]) {
        return;
      }
      const view = viewsRef.current.get(itemId);
      if (!view) {
        return;
      }
      const container = view.container;
      dragStateRef.current = {
        id: itemId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        originX: container.x,
        originY: container.y,
      };
      setDraggingItemId(itemId);
      container.scale.set(1.12);
      container.alpha = 1;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [activePair.length, currentStep.activeIndices, currentStep.items, currentStep.kind, isPlaying, isResolving],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragStateRef.current;
      if (!drag) {
        return;
      }
      const view = viewsRef.current.get(drag.id);
      if (!view) {
        return;
      }
      const delta = event.clientX - drag.startClientX;
      view.container.x = drag.originX + delta;
    },
    [],
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragStateRef.current;
      if (!drag) {
        return;
      }
      dragStateRef.current = null;
      setDraggingItemId(null);
      const view = viewsRef.current.get(drag.id);
      if (view) {
        view.container.scale.set(1.06);
        view.container.alpha = 1;
      }
      handleDrop(drag.id, event.clientX);
    },
    [handleDrop],
  );

  useEffect(() => {
    const app = appRef.current;
    if (!app || !stageReady) {
      return;
    }
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;
    drawStage(
      app,
      currentStep,
      viewsRef.current,
      targetsRef.current,
      !isResolving && !isPlaying,
      feedback?.tone === "retry" ? feedback.hintTargetId ?? null : null,
      tweensRef.current,
      prevPositionsRef.current,
      pendingDropPositionRef.current,
      glowRef.current,
      isLight,
    );
    if (currentStep.kind === "swap") {
      pendingDropPositionRef.current = null;
    }
  }, [currentStep, isPlaying, isResolving, feedback, stageReady, settings.theme]);

  const applyCustomValues = () => {
    const values = customInput
      .split(/[\s,，、]+/)
      .filter(Boolean)
      .map((part) => Number(part));

    if (values.length < 2 || values.length > 8) {
      setInputError("请输入 2～8 个数字。");
      return;
    }
    if (values.some((value) => !Number.isInteger(value) || value < 1 || value > 99)) {
      setInputError("每个数字都需要是 1～99 之间的整数。");
      return;
    }
    resetWithValues(values);
  };

  const toggleDemo = () => {
    clearResolutionTimers();
    setIsResolving(false);
    setFeedback(null);
    if (!isPlaying && stepIndex >= steps.length - 1) {
      setStepIndex(0);
    }
    setIsPlaying((current) => !current);
  };

  // 自动演示：isPlaying 时按 speedDelay 逐步骤推进，到达终点自动停止。
  useEffect(() => {
    if (!isPlaying || isResolving) {
      return;
    }
    if (stepIndex >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setFeedback(null);
      setStepIndex((current) => Math.min(steps.length - 1, current + 1));
    }, speedDelay);
    return () => window.clearTimeout(timer);
  }, [isPlaying, isResolving, speedDelay, stepIndex, steps.length]);

  const continueFromMarker = () => {
    setFeedback(null);
    setStepIndex((current) => Math.min(steps.length - 1, current + 1));
  };

  const stepForward = () => {
    clearResolutionTimers();
    setIsResolving(false);
    setFeedback(null);
    setStepIndex((current) => Math.min(steps.length - 1, current + 1));
  };

  const stepBack = () => {
    clearResolutionTimers();
    setIsResolving(false);
    setFeedback(null);
    setStepIndex((current) => Math.max(0, current - 1));
  };

  const handleKeyboard = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) {
      return;
    }
    if (event.key === " ") {
      event.preventDefault();
      toggleDemo();
    } else if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      resetCurrent();
    }
  };

  const prompt = (() => {
    if (feedback) {
      return feedback.message;
    }
    if (isPlaying) {
      return MESSAGES.demoPlaying;
    }
    if (currentStep.kind === "ready") {
      return MESSAGES.readyTitle;
    }
    if (currentStep.kind === "compare" && activePair.length === 2) {
      return activePair[0].value > activePair[1].value
        ? MESSAGES.compareSwap
        : MESSAGES.compareKeep;
    }
    if (currentStep.kind === "swap") {
      return MESSAGES.swap;
    }
    if (currentStep.kind === "pass") {
      return MESSAGES.pass;
    }
    return MESSAGES.complete;
  })();

  const promptTone = feedback
    ? feedback.tone
    : currentStep.kind === "complete"
      ? "success"
      : "neutral";

  const maxPass = Math.max(1, ...steps.map((step) => step.pass));
  const roundDots = Array.from({ length: maxPass }, (_, index) => index + 1);

  const currentCodeLine = CODE_LINES[currentStep.codeLine - 1] ?? "// 准备开始";

  const handleCodeEditorMount: OnMount = useCallback((editor, monaco) => {
    codeEditorRef.current = editor;
    codeMonacoRef.current = monaco;
    setCodeEditorMounted(true);
    // 代码量不大，按实际内容高度全部铺开，避免右侧出现滚动条。
    const updateHeight = () => {
      setCodeEditorHeight(editor.getContentHeight() + 2);
    };
    updateHeight();
    codeContentSizeDisposableRef.current?.dispose();
    codeContentSizeDisposableRef.current = editor.onDidContentSizeChange(updateHeight);
  }, []);

  useEffect(() => {
    return () => {
      codeContentSizeDisposableRef.current?.dispose();
      codeContentSizeDisposableRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = codeEditorRef.current;
    const monaco = codeMonacoRef.current;
    if (!editor || !monaco || !codeEditorMounted) {
      return;
    }

    const activeLine = Math.min(Math.max(currentStep.codeLine, 1), CODE_LINES.length);
    codeDecorationIdsRef.current = editor.deltaDecorations(codeDecorationIdsRef.current, [
      {
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: {
          isWholeLine: true,
          className: "bubble-v2-monaco-active-line",
          lineNumberClassName: "bubble-v2-monaco-active-line-number",
          linesDecorationsClassName: "bubble-v2-monaco-active-gutter",
        },
      },
    ]);
    editor.revealLineInCenterIfOutsideViewport(activeLine);
  }, [codeEditorMounted, currentStep.codeLine]);

  const hitTargetLayout =
    stageSize.width > 0
      ? getStageLayout(stageSize.width, stageSize.height, currentStep.items.length)
      : null;

  return (
    <section
      className="bubble-v2-lab"
      aria-label="冒泡排序互动实验（儿童友好版）"
      onKeyDown={handleKeyboard}
      tabIndex={0}
    >
      <header className="bubble-v2-head">
        <strong>冒泡排序 · 互动</strong>
        <div className="bubble-v2-head-actions">
          <button type="button" aria-pressed={codeOpen} onClick={() => setCodeOpen((current) => !current)}>
            <Code2 size={18} />
            {codeOpen ? "收起代码" : "看看代码"}
          </button>
          <button type="button" onClick={() => resetWithValues(generateRandomValues())}>
            <Shuffle size={18} />
            换一组
          </button>
        </div>
      </header>

      <div className="bubble-v2-rounds" aria-label={`冒泡排序共 ${maxPass} 轮`}>
        {roundDots.map((round) => {
          const done = currentStep.pass > round || currentStep.kind === "complete";
          const active = currentStep.pass === round && !done;
          return (
            <span
              className={`bubble-v2-round-dot ${done ? "done" : ""} ${active ? "active" : ""}`}
              key={round}
              aria-label={`第 ${round} 轮${done ? "，已完成" : ""}`}
            >
              {done ? "✓" : round}
            </span>
          );
        })}
        <span className="bubble-v2-round-label">
          第 {currentStep.pass || 1} 轮 · 比较 {currentStep.comparisons} 次
        </span>
      </div>

      <p className={`bubble-v2-prompt bubble-v2-prompt-${promptTone}`} aria-live="polite">
        {prompt}
      </p>

      <div className="bubble-v2-workspace">
        <div className="bubble-v2-interaction">
          <div className="pixi-stage-host bubble-v2-stage" role="application" aria-label={prompt}>
        <div className="pixi-canvas-mount" ref={canvasMountRef} />
        {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}
        {!isPlaying &&
          !isResolving &&
          currentStep.kind === "compare" &&
          hitTargetLayout &&
          currentStep.activeIndices.map((index) => {
            const item = currentStep.items[index];
            const hitMaxValue = Math.max(...currentStep.items.map((entry) => entry.value));
            const barHeight = 48 + (item.value / hitMaxValue) * (Math.min(176, stageSize.height - 175) - 48);
            return (
              <button
                type="button"
                className={`bubble-v2-hit-target ${draggingItemId === item.id ? "dragging" : ""}`}
                aria-label={`拖动数字 ${item.value}`}
                key={item.id}
                onPointerDown={(event) => beginDrag(item.id, event)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onClick={(event) => {
                  if (event.detail === 0) {
                    resolveChoice("item", item.id);
                  }
                }}
                style={{
                  width: `${hitTargetLayout.barWidth + 14}px`,
                  height: `${barHeight + 14}px`,
                  left: `${
                    hitTargetLayout.startX +
                    index * (hitTargetLayout.barWidth + hitTargetLayout.gap) -
                    (hitTargetLayout.barWidth + 14) / 2
                  }px`,
                  top: `${hitTargetLayout.floorY - barHeight - 7}px`,
                }}
              />
            );
          })}
      </div>

      <div className="bubble-v2-actions" aria-label="互动控制">
        <button type="button" onClick={stepBack} aria-label="上一步">
          <SkipBack size={20} />
          上一步
        </button>
        <button type="button" onClick={stepForward} aria-label="下一步">
          下一步
          <SkipForward size={20} />
        </button>
        <button
          type="button"
          className="bubble-v2-primary"
          onClick={currentStep.kind === "ready" ? continueFromMarker : toggleDemo}
        >
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
          {isPlaying ? "暂停演示" : currentStep.kind === "ready" ? MESSAGES.readyAction : "观看演示"}
        </button>
        <button type="button" onClick={resetCurrent} aria-label="重新开始">
          <RotateCcw size={20} />
          重新开始
        </button>
      </div>

      <div className={`bubble-v2-feedback ${feedback?.tone ?? ""}`} aria-live="polite">
        {feedback ? (
          <strong>{feedback.message}</strong>
        ) : isPlaying ? (
          <strong>正在自动演示，你也可以随时暂停并自己拖。</strong>
        ) : currentStep.kind === "compare" ? (
          <span>先看左边这两个数：谁更大？</span>
        ) : currentStep.kind === "pass" ? (
          <span>最右边的数已经排好，下一轮不用再动它。</span>
        ) : currentStep.kind === "complete" ? (
          <strong>你亲手让所有数字从小到大排好了！</strong>
        ) : (
          <span>准备好了吗？按"开始"动手试试。</span>
        )}
        </div>
        </div>

        {codeOpen && (
          <div
            className="bubble-v2-code"
            aria-label="C++ 冒泡排序代码"
            data-active-code-line={currentStep.codeLine}
          >
          <div className="bubble-v2-code-label">代码正在做什么（黄色高亮行）</div>
          <div className="bubble-v2-monaco-editor">
            <Editor
              height={codeEditorHeight}
              language="cpp"
              theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
              value={CODE_LINES.join("\n")}
              loading={null}
              options={{
                automaticLayout: true,
                ariaLabel: "冒泡排序 C++ 代码",
                contextmenu: false,
                folding: false,
                glyphMargin: false,
                lineDecorationsWidth: 8,
                lineNumbers: "on",
                lineNumbersMinChars: 2,
                minimap: { enabled: false },
                padding: { top: 8, bottom: 8 },
                readOnly: true,
                renderLineHighlight: "none",
                scrollBeyondLastLine: false,
                selectOnLineNumbers: false,
                wordWrap: "on",
                wrappingIndent: "same",
              }}
              onMount={handleCodeEditorMount}
            />
          </div>
          <div className="bubble-v2-settings">
            <div className="bubble-v2-speed" aria-label="演示速度">
              {SPEED_OPTIONS.map((option) => (
                <button
                  type="button"
                  className={speedDelay === option.delay ? "active" : ""}
                  key={option.label}
                  onClick={() => setSpeedDelay(option.delay)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label className="bubble-v2-custom-input">
              <span>换一组数字（2～8 个）</span>
              <input
                aria-label="自定义排序数字"
                value={customInput}
                onChange={(event) => setCustomInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    applyCustomValues();
                  }
                }}
                placeholder="例如：58, 24, 76"
              />
              <button type="button" onClick={applyCustomValues}>
                应用
              </button>
            </label>
            {inputError && <p className="bubble-v2-input-error">{inputError}</p>}
          </div>
        </div>
        )}
      </div>
    </section>
  );
}
