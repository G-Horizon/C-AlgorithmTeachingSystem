import {
  ChevronDown,
  Gauge,
  Moon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sun,
} from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  Application,
  Container,
  Graphics,
  Rectangle,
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

type MotionTarget = {
  x: number;
  y: number;
  scale: number;
  alpha: number;
};

type Feedback = {
  tone: "success" | "retry";
  message: string;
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
type BubbleTheme = "dark" | "light";

const DEFAULT_VALUES = [58, 24, 76, 39, 91, 46, 12, 67];
const CODE_LINES = [
  "for (int round = 0; round < n - 1; round++) {",
  "    bool changed = false;",
  "    for (int j = 0; j < n - 1 - round; j++) {",
  "        if (a[j] > a[j + 1]) {",
  "            swap(a[j], a[j + 1]);",
  "            changed = true;",
  "    if (!changed) break;",
];

const SPEED_OPTIONS = [
  { label: "慢速", delay: 1100 },
  { label: "标准", delay: 720 },
  { label: "快速", delay: 380 },
];

const THEME_STORAGE_KEY = "bubble-sort-theme";

function cloneItems(items: BubbleItem[]) {
  return items.map((item) => ({ ...item }));
}

function createItems(values: number[]) {
  return values.map((value, index) => ({
    id: `bubble-item-${index}`,
    value,
  }));
}

function generateRandomValues() {
  const count = 7;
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
      codeLine: changed ? 1 : 7,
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
    codeLine: 7,
  });

  return steps;
}

function colorForItem(step: BubbleStep, index: number) {
  const isActive = step.activeIndices.includes(index);
  const isSorted = index >= step.sortedFrom || step.kind === "complete";

  if (step.kind === "swap" && isActive) {
    return { fill: 0xff718d, stroke: 0xffc2cf };
  }
  if (step.kind === "compare" && isActive) {
    return { fill: 0xffbd59, stroke: 0xffe4ad };
  }
  if (isSorted) {
    return { fill: 0x4bddaa, stroke: 0xc1f7e1 };
  }
  return { fill: 0x5e8dff, stroke: 0xc8d7ff };
}

function getStageLayout(width: number, height: number, itemCount: number): StageLayout {
  const usableWidth = Math.max(240, width - 72);
  const gap = Math.min(22, usableWidth / itemCount / 4);
  const barWidth = Math.min(86, (usableWidth - gap * (itemCount - 1)) / itemCount);
  const totalWidth = barWidth * itemCount + gap * (itemCount - 1);
  return {
    barWidth,
    gap,
    startX: (width - totalWidth) / 2 + barWidth / 2,
    floorY: Math.max(250, height - 58),
  };
}

function drawStage(
  app: Application,
  step: BubbleStep,
  backdrop: Graphics,
  views: Map<string, ItemView>,
  targets: Map<string, MotionTarget>,
  interactionEnabled: boolean,
  theme: BubbleTheme,
  onItemTap: (id: string) => void,
) {
  const width = app.screen.width;
  const height = app.screen.height;
  if (width < 10 || height < 10) {
    return;
  }

  const itemCount = step.items.length;
  const { barWidth, gap, startX, floorY } = getStageLayout(width, height, itemCount);
  const stagePalette =
    theme === "light"
      ? {
          background: 0xf4f7fc,
          grid: 0x7c91b0,
          shadow: 0x203555,
          activeOverlay: 0xffbd59,
          sortedOverlay: 0x35b893,
        }
      : {
          background: 0x081329,
          grid: 0x91a8d5,
          shadow: 0x020817,
          activeOverlay: 0xffbd59,
          sortedOverlay: 0x4bddaa,
        };

  backdrop.clear();
  backdrop
    .roundRect(0, 0, width, height, 26)
    .fill({ color: stagePalette.background, alpha: 1 });

  for (let line = 0; line < 4; line += 1) {
    const y = floorY - line * 64;
    backdrop
      .moveTo(30, y)
      .lineTo(width - 30, y)
      .stroke({ color: stagePalette.grid, width: 1, alpha: line === 0 ? 0.28 : 0.11 });
  }

  if (step.kind === "compare" || step.kind === "swap") {
    const firstActive = step.activeIndices[0];
    const activeX = startX + firstActive * (barWidth + gap);
    backdrop
      .roundRect(
        activeX - barWidth / 2 - 14,
        30,
        barWidth * 2 + gap + 28,
        floorY - 8,
        22,
      )
      .fill({
        color: step.kind === "swap" ? 0xff718d : stagePalette.activeOverlay,
        alpha: theme === "light" ? 0.13 : 0.075,
      });
  }

  if (step.sortedFrom < itemCount) {
    const sortedX = startX + step.sortedFrom * (barWidth + gap) - barWidth / 2 - 10;
    backdrop
      .roundRect(sortedX, 30, width - sortedX - 22, floorY - 8, 22)
      .fill({ color: stagePalette.sortedOverlay, alpha: theme === "light" ? 0.1 : 0.045 });
  }

  const activeIds = new Set(step.items.map((item) => item.id));
  for (const [id, view] of views.entries()) {
    if (!activeIds.has(id)) {
      app.stage.removeChild(view.container);
      view.container.destroy({ children: true });
      views.delete(id);
      targets.delete(id);
    }
  }

  step.items.forEach((item, index) => {
    let view = views.get(item.id);
    if (!view) {
      const container = new Container();
      const bar = new Graphics();
      const valueLabel = new Text({
        text: String(item.value),
        style: {
          fill: 0xffffff,
          fontFamily: "Inter, Microsoft YaHei, sans-serif",
          fontSize: 23,
          fontWeight: "700",
        },
      });
      valueLabel.anchor.set(0.5);
      container.addChild(bar, valueLabel);
      container.on("pointertap", () => onItemTap(item.id));
      app.stage.addChild(container);
      view = { container, bar, valueLabel };
      views.set(item.id, view);
    }

    const barHeight = 64 + (item.value / 99) * Math.min(176, height - 175);
    const colors = colorForItem(step, index);
    const isActive = step.activeIndices.includes(index);
    const isSorted = index >= step.sortedFrom || step.kind === "complete";

    view.bar
      .clear()
      .roundRect(-barWidth / 2 + 3, -barHeight + 7, barWidth, barHeight, 16)
      .fill({ color: stagePalette.shadow, alpha: theme === "light" ? 0.15 : 0.3 })
      .roundRect(-barWidth / 2, -barHeight, barWidth, barHeight, 16)
      .fill({ color: colors.fill, alpha: 0.96 })
      .stroke({ color: colors.stroke, width: isActive ? 2 : 1, alpha: isActive ? 0.95 : 0.45 });

    view.valueLabel.text = String(item.value);
    view.valueLabel.y = -barHeight + 29;
    view.container.hitArea = new Rectangle(
      -barWidth / 2 - 7,
      -barHeight - 7,
      barWidth + 14,
      barHeight + 14,
    );
    view.container.eventMode =
      interactionEnabled && step.kind === "compare" && isActive ? "static" : "none";
    view.container.cursor =
      interactionEnabled && step.kind === "compare" && isActive ? "pointer" : "default";

    const target = {
      x: startX + index * (barWidth + gap),
      y: floorY - (isActive ? 16 : 0),
      scale: isActive ? 1.045 : 1,
      alpha: isActive || isSorted || step.kind === "ready" || step.kind === "complete" ? 1 : 0.78,
    };
    targets.set(item.id, target);
    if (!Number.isFinite(view.container.x) || view.container.x === 0) {
      view.container.x = target.x;
      view.container.y = target.y;
      view.container.scale.set(target.scale);
      view.container.alpha = target.alpha;
    }
  });
}

export default function InteractiveBubbleSort() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const backdropRef = useRef<Graphics | null>(null);
  const viewsRef = useRef(new Map<string, ItemView>());
  const targetsRef = useRef(new Map<string, MotionTarget>());
  const itemTapRef = useRef<(id: string) => void>(() => undefined);
  const timersRef = useRef<number[]>([]);
  const dragStateRef = useRef<DragState | null>(null);
  const codeEditorRef = useRef<MonacoCodeEditor | null>(null);
  const codeMonacoRef = useRef<MonacoApi | null>(null);
  const codeDecorationIdsRef = useRef<string[]>([]);
  const renderStateRef = useRef<{
    step: BubbleStep;
    interactionEnabled: boolean;
    theme: BubbleTheme;
  } | null>(null);

  const [initialItems, setInitialItems] = useState(() => createItems(DEFAULT_VALUES));
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [speedDelay, setSpeedDelay] = useState(720);
  const [customInput, setCustomInput] = useState(DEFAULT_VALUES.join(", "));
  const [inputError, setInputError] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [stageReady, setStageReady] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [codeEditorMounted, setCodeEditorMounted] = useState(false);
  const [theme, setTheme] = useState<BubbleTheme>(() => {
    if (typeof window === "undefined") {
      return "dark";
    }
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  const steps = useMemo(() => buildBubbleSteps(initialItems), [initialItems]);
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];
  const activePair = currentStep.activeIndices.map((index) => currentStep.items[index]);
  renderStateRef.current = {
    step: currentStep,
    interactionEnabled: !isResolving && !isPlaying,
    theme,
  };
  const roundCount = Math.max(1, initialItems.length - 1);
  const roundProgress = Math.min(
    100,
    ((currentStep.pass || 0) / roundCount) * 100,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme persistence is optional when storage is unavailable.
    }
  }, [theme]);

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
          message: shouldSwap
            ? "再看一眼：左边更大的数字才需要向右走。"
            : "它们已经从小到大排好了，不用移动。",
        });
        timersRef.current.push(
          window.setTimeout(() => setFeedback(null), 1100),
        );
        return;
      }

      setIsResolving(true);
      setFeedback({
        tone: "success",
        message: shouldSwap ? "对，就是它。看它向右冒泡。" : "判断正确，顺序保持不动。",
      });

      if (steps[stepIndex + 1]?.kind === "swap") {
        timersRef.current.push(
          window.setTimeout(() => setStepIndex(stepIndex + 1), 180),
          window.setTimeout(() => {
            setStepIndex(Math.min(steps.length - 1, stepIndex + 2));
            setIsResolving(false);
            setFeedback(null);
          }, 980),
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
    [
      activePair,
      clearResolutionTimers,
      currentStep.kind,
      isPlaying,
      isResolving,
      stepIndex,
      steps,
    ],
  );

  itemTapRef.current = (id) => resolveChoice("item", id);

  const handleDrop = useCallback(
    (itemId: string, releaseX: number) => {
      if (currentStep.kind !== "compare" || activePair.length !== 2) {
        return;
      }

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
          message: shouldSwap
            ? "再拖远一点：让左边较大的数字越过右边，再松手。"
            : "这一对已经有序，不需要交换。",
        });
        timersRef.current.push(
          window.setTimeout(() => setFeedback(null), 1100),
        );
        return;
      }

      if (crossedToRight) {
        const view = viewsRef.current.get(itemId);
        if (view && rightTarget) {
          view.container.x = rightTarget.x;
          view.container.y = rightTarget.y - 4;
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
        isPlaying ||
        !currentStep.activeIndices.some((index) => currentStep.items[index].id === itemId)
      ) {
        return;
      }

      const view = viewsRef.current.get(itemId);
      if (!view) {
        return;
      }

      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      dragStateRef.current = {
        id: itemId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        originX: view.container.x,
        originY: view.container.y,
      };
      setFeedback(null);
      setDraggingItemId(itemId);
    },
    [activePair.length, currentStep, isPlaying, isResolving],
  );

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }

      const view = viewsRef.current.get(drag.id);
      const app = appRef.current;
      const host = canvasMountRef.current;
      if (!view || !app || !host) {
        return;
      }

      const rect = host.getBoundingClientRect();
      const scaleX = rect.width > 0 ? app.screen.width / rect.width : 1;
      view.container.x = drag.originX + (event.clientX - drag.startClientX) * scaleX;
      view.container.y = drag.originY - 12;
      view.container.scale.set(1.08);
      event.preventDefault();
    };

    const handlePointerUp = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }

      const view = viewsRef.current.get(drag.id);
      const releaseX = view?.container.x ?? drag.originX;
      dragStateRef.current = null;
      setDraggingItemId(null);
      handleDrop(drag.id, releaseX);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [handleDrop]);

  useEffect(() => {
    return clearResolutionTimers;
  }, [clearResolutionTimers]);

  useEffect(() => {
    if (!isPlaying) {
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
  }, [isPlaying, speedDelay, stepIndex, steps.length]);

  useEffect(() => {
    if (
      isPlaying ||
      isResolving ||
      feedback ||
      currentStep.kind !== "compare" ||
      activePair.length !== 2 ||
      activePair[0].value > activePair[1].value
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!dragStateRef.current) {
        resolveChoice("keep");
      }
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [activePair, currentStep.kind, feedback, isPlaying, isResolving, resolveChoice]);

  useEffect(() => {
    const host = canvasMountRef.current;
    if (!host) {
      return;
    }

    let disposed = false;
    let initialized = false;
    const app = new Application();
    let resizeObserver: ResizeObserver | null = null;

    const updateMotion = (ticker: Ticker) => {
      const easing = Math.min(1, ticker.deltaTime * 0.18);
      for (const [id, view] of viewsRef.current.entries()) {
        const target = targetsRef.current.get(id);
        if (!target) {
          continue;
        }
        view.container.x += (target.x - view.container.x) * easing;
        view.container.y += (target.y - view.container.y) * easing;
        const scale = view.container.scale.x + (target.scale - view.container.scale.x) * easing;
        view.container.scale.set(scale);
        view.container.alpha += (target.alpha - view.container.alpha) * easing;
      }
    };

    void app
      .init({
        resizeTo: host,
        backgroundAlpha: 0,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
        preference: "webgl",
      })
      .then(() => {
        initialized = true;
        if (disposed) {
          app.destroy();
          return;
        }

        appRef.current = app;
        app.canvas.className = "pixi-bubble-canvas";
        app.canvas.setAttribute("aria-label", "可以直接拖动数字的冒泡排序互动动画");
        host.appendChild(app.canvas);

        const backdrop = new Graphics();
        backdropRef.current = backdrop;
        app.stage.addChild(backdrop);
        app.stage.eventMode = "static";
        app.stage.hitArea = app.screen;
        app.ticker.add(updateMotion);
        drawStage(
          app,
          currentStep,
          backdrop,
          viewsRef.current,
          targetsRef.current,
          !isResolving && !isPlaying,
          theme,
          (id) => itemTapRef.current(id),
        );

        resizeObserver = new ResizeObserver(() => {
          window.requestAnimationFrame(() => {
            setStageSize((current) => {
              const next = { width: host.clientWidth, height: host.clientHeight };
              return current.width === next.width && current.height === next.height ? current : next;
            });
            const renderState = renderStateRef.current;
            if (appRef.current === app && backdropRef.current && renderState) {
              app.stage.hitArea = app.screen;
              drawStage(
                app,
                renderState.step,
                backdropRef.current,
                viewsRef.current,
                targetsRef.current,
                renderState.interactionEnabled,
                renderState.theme,
                (id) => itemTapRef.current(id),
              );
            }
          });
        });
        resizeObserver.observe(host);
        setStageSize({ width: host.clientWidth, height: host.clientHeight });
        setStageReady(true);
      });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      setStageReady(false);
      if (appRef.current === app) {
        appRef.current = null;
        backdropRef.current = null;
      }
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

  useEffect(() => {
    const app = appRef.current;
    const backdrop = backdropRef.current;
    if (!app || !backdrop) {
      return;
    }
    drawStage(
      app,
      currentStep,
      backdrop,
      viewsRef.current,
      targetsRef.current,
      !isResolving && !isPlaying,
      theme,
      (id) => itemTapRef.current(id),
    );
  }, [currentStep, isPlaying, isResolving, theme]);

  const applyCustomValues = () => {
    const values = customInput
      .split(/[\s,，、]+/)
      .filter(Boolean)
      .map((part) => Number(part));

    if (values.length < 4 || values.length > 10) {
      setInputError("请输入 4～10 个数字。");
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

  const continueFromMarker = () => {
    setFeedback(null);
    setStepIndex((current) => Math.min(steps.length - 1, current + 1));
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
    if (currentStep.kind === "ready") {
      return {
        eyebrow: "第一步：先看相邻的两个数",
        title: "把最大的数推到最右边",
        description: "数字像排队一样站好。每次只看挨着的两个，先找到这一轮里最大的数。",
      };
    }
    if (currentStep.kind === "compare" && activePair.length === 2) {
      return {
        eyebrow: `第 ${currentStep.pass} 轮：看这一对`,
        title: `${activePair[0].value}  和  ${activePair[1].value}`,
        description:
          activePair[0].value > activePair[1].value
            ? "左边比较大，把它拖过右边的数字，再松手。"
            : "左边没有更大，它们已经排对了，等它们继续往下比较。",
      };
    }
    if (currentStep.kind === "swap") {
      return {
        eyebrow: `第 ${currentStep.pass} 轮：做得好`,
        title: "大的数字向右走一格",
        description: "就像排队时让高个子往后站，接下来继续看下一对。",
      };
    }
    if (currentStep.kind === "pass") {
      const settled = currentStep.items[currentStep.sortedFrom];
      return {
        eyebrow: `第 ${currentStep.pass} 轮结束`,
        title: `${settled?.value ?? "最大的数"} 找到位置了`,
        description: "这一轮最大的数已经站到右边。下一轮不用再动它。",
      };
    }
    return {
      eyebrow: "最后一步：检查完成",
      title: "所有数字都排好了",
      description: "从左到右越来越大，这就是冒泡排序。你刚刚让大数一步一步往右走。",
    };
  })();

  const explanationStep =
    currentStep.kind === "complete"
      ? 3
      : currentStep.kind === "swap" || currentStep.kind === "pass"
        ? 2
        : 1;

  const currentCodeLine = CODE_LINES[currentStep.codeLine - 1] ?? "// 准备开始";

  const handleCodeEditorMount: OnMount = useCallback((editor, monaco) => {
    codeEditorRef.current = editor;
    codeMonacoRef.current = monaco;
    setCodeEditorMounted(true);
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
          className: "bubble-monaco-active-line",
          lineNumberClassName: "bubble-monaco-active-line-number",
          linesDecorationsClassName: "bubble-monaco-active-gutter",
        },
      },
    ]);
    editor.revealLineInCenterIfOutsideViewport(activeLine);
  }, [codeEditorMounted, currentStep.codeLine]);
  const animationState = (() => {
    if (feedback) {
      return {
        title: feedback.tone === "retry" ? "需要再试一次" : "刚刚做对了",
        detail: feedback.message,
      };
    }
    if (isPlaying) {
      return {
        title: "自动演示中",
        detail: "数字正在一对一对地比较。",
      };
    }
    if (currentStep.kind === "compare" && activePair.length === 2) {
      return {
        title: `正在比较 ${activePair[0].value} 和 ${activePair[1].value}`,
        detail:
          activePair[0].value > activePair[1].value
            ? "左边较大，准备把它往右拖。"
            : "左边不大于右边，这一对不用交换。",
      };
    }
    if (currentStep.kind === "swap") {
      return {
        title: "正在交换位置",
        detail: "较大的数字向右移动一格。",
      };
    }
    if (currentStep.kind === "pass") {
      return {
        title: "这一轮完成了",
        detail: "这一轮最大的数字已经到最右边。",
      };
    }
    return {
      title: "排序完成",
      detail: "所有数字已经从小到大排好。",
    };
  })();

  const plainStep = (() => {
    if (currentStep.kind === "compare" && activePair.length === 2) {
      return {
        title: "先比大小",
        detail:
          activePair[0].value > activePair[1].value
            ? "左边更大，把它拖到右边。"
            : "左边较小，不用移动，等下一对。",
      };
    }
    if (currentStep.kind === "swap") {
      return {
        title: "让大数往右走",
        detail: "像排队一样，较大的数往后站一格。",
      };
    }
    if (currentStep.kind === "pass") {
      return {
        title: "记住最右边",
        detail: "它已经找到位置，下一轮先不用管它。",
      };
    }
    return {
      title: "从小到大排队",
      detail: "每一轮都把最大的数送到右边。",
    };
  })();

  const hitTargetLayout =
    stageSize.width > 0
      ? getStageLayout(stageSize.width, stageSize.height, currentStep.items.length)
      : null;

  return (
    <section
      className={`interactive-bubble-lab bubble-focus-lab ${theme === "light" ? "bubble-light-theme" : ""}`}
      aria-label="PixiJS 冒泡排序互动实验"
      onKeyDown={handleKeyboard}
      tabIndex={0}
    >
      <header className="bubble-focus-head">
        <div className="bubble-head-actions">
          <button
            type="button"
            className="bubble-theme-toggle"
            aria-label={theme === "light" ? "切换到深色主题" : "切换到白色主题"}
            aria-pressed={theme === "light"}
            onClick={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            {theme === "light" ? "深色" : "白色"}
          </button>
        <span>冒泡排序 · 互动</span>
        <button type="button" onClick={() => resetWithValues(generateRandomValues())}>
          <Shuffle size={15} />
          换一组
        </button>
        </div>
      </header>

      <div className="bubble-focus-prompt" aria-live="polite">
        <p>{prompt.eyebrow}</p>
        <h3>{prompt.title}</h3>
        <span>{prompt.description}</span>
      </div>

      <ol className="bubble-lesson-steps" aria-label="冒泡排序的三个小步骤">
        {[
          { title: "看一对", description: "只看挨着的两个数" },
          { title: "大数右移", description: "左边更大，就拖到右边" },
          { title: "继续排队", description: "一对一对地往后看" },
        ].map((step, index) => (
          <li className={index + 1 === explanationStep ? "active" : index + 1 < explanationStep ? "done" : ""} key={step.title}>
            <span className="bubble-lesson-step-number">{index + 1}</span>
            <span>
              <strong>{step.title}</strong>
              <small>{step.description}</small>
            </span>
          </li>
        ))}
      </ol>

      <div className="bubble-round-progress" aria-label={`排序轮次进度 ${Math.round(roundProgress)}%`}>
        <span style={{ width: `${roundProgress}%` }} />
      </div>

      <div className="bubble-main-grid">
        <div className="bubble-animation-column">
      <div
        className="pixi-stage-host bubble-focus-stage"
        role="application"
        aria-label={`${prompt.title}。${prompt.description}`}
      >
        <div className="pixi-canvas-mount" ref={canvasMountRef} />
        {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}
        {!isPlaying &&
          !isResolving &&
          currentStep.kind === "compare" &&
          hitTargetLayout &&
          currentStep.activeIndices.map((index) => {
            const item = currentStep.items[index];
            const barHeight =
              64 + (item.value / 99) * Math.min(176, stageSize.height - 175);
            return (
              <button
                type="button"
                className={`bubble-canvas-hit-target ${draggingItemId === item.id ? "dragging" : ""}`}
                aria-label={`拖动数字 ${item.value}`}
                key={item.id}
                onPointerDown={(event) => beginDrag(item.id, event)}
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
                    index * (hitTargetLayout.barWidth + hitTargetLayout.gap)
                  }px`,
                  top: `${hitTargetLayout.floorY - 16 - barHeight - 7}px`,
                }}
              />
            );
          })}
      </div>

      <div className="bubble-sync-bar" aria-label="实时讲解" aria-live="polite">
        <article>
          <span className="bubble-sync-label">动画状态</span>
          <strong>{animationState.title}</strong>
          <small>{animationState.detail}</small>
        </article>
        <article className="bubble-sync-code">
          <span className="bubble-sync-label">当前代码行</span>
          <div className="bubble-sync-code-line">
            <b>{currentStep.codeLine}</b>
            <div className="bubble-sync-line-editor">
              <Editor
                height="26px"
                language="cpp"
                theme={theme === "light" ? "bubble-light" : "bubble-dark"}
                value={currentCodeLine.trim()}
                loading={null}
                options={{
                  automaticLayout: true,
                  contextmenu: false,
                  folding: false,
                  glyphMargin: false,
                  lineDecorationsWidth: 0,
                  lineNumbers: "off",
                  minimap: { enabled: false },
                  padding: { top: 1, bottom: 1 },
                  readOnly: true,
                  renderLineHighlight: "none",
                  scrollBeyondLastLine: false,
                  wordWrap: "off",
                }}
              />
            </div>
          </div>
        </article>
        <article>
          <span className="bubble-sync-label">通俗易懂的步骤说明</span>
          <strong>{plainStep.title}</strong>
          <small>{plainStep.detail}</small>
        </article>
      </div>

      <div className={`bubble-decision-rail ${feedback?.tone ?? ""}`} aria-live="polite">
        {feedback ? (
          <strong>{feedback.message}</strong>
        ) : isPlaying ? (
          <strong>正在自动演示，你也可以随时暂停并接手。</strong>
        ) : currentStep.kind === "ready" ? (
          <>
            <span>准备好了吗？</span>
            <button type="button" className="bubble-primary-action" onClick={continueFromMarker}>
              开始
            </button>
          </>
        ) : currentStep.kind === "compare" ? (
          <>
            <span className="bubble-drag-hint">拖动需要向右移动的数字</span>
            <span className="bubble-drag-subhint">已经有序时，系统会自己继续</span>
          </>
        ) : currentStep.kind === "swap" ? (
          <strong>交换中…</strong>
        ) : currentStep.kind === "pass" ? (
          <>
            <span>这一轮结束</span>
            <button type="button" className="bubble-primary-action" onClick={continueFromMarker}>
              继续
            </button>
          </>
        ) : (
          <>
            <span>你已经掌握了一轮“冒泡”</span>
            <button
              type="button"
              className="bubble-primary-action"
              onClick={() => resetWithValues(generateRandomValues())}
            >
              再挑战一组
            </button>
          </>
        )}
      </div>

      <div className="bubble-quiet-actions">
        <button type="button" onClick={toggleDemo}>
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          {isPlaying ? "暂停演示" : "观看演示"}
        </button>
        <button type="button" onClick={resetCurrent}>
          <RotateCcw size={15} />
          重新开始
        </button>
        <span>
          第 {currentStep.pass || 1} 轮 · 已比较 {currentStep.comparisons} 次
        </span>
      </div>

        </div>

      <details className="bubble-more" open>
        <summary>
          <span>代码、速度与自定义数据</span>
          <ChevronDown size={17} />
        </summary>
        <div className="bubble-more-grid">
          <div className="bubble-code-panel">
            <span className="bubble-inspector-label">代码正在做什么</span>
            <div className="bubble-monaco-editor" aria-label="C++ 排序代码">
              <Editor
                height="230px"
                language="cpp"
                theme={theme === "light" ? "bubble-light" : "bubble-dark"}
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
          </div>

          <div className="bubble-settings">
            <div className="bubble-speed-control" aria-label="播放速度">
              <Gauge size={16} />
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

            <label className="bubble-custom-input">
              <span>换一组数字</span>
              <input
                aria-label="自定义排序数字"
                value={customInput}
                onChange={(event) => setCustomInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    applyCustomValues();
                  }
                }}
                placeholder="例如：58, 24, 76, 39"
              />
              <button type="button" onClick={applyCustomValues}>
                <RefreshCw size={16} />
                应用
              </button>
            </label>
            {inputError && <p className="bubble-input-error">{inputError}</p>}
          </div>
        </div>
      </details>
      </div>
    </section>
  );
}
