import {
  Code2,
  Crown,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { Application, Container, Graphics, Text, type Ticker } from "pixi.js";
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
  SELECTION_SORT_CODE_LINES,
  SELECTION_SORT_DEMO_VALUES,
  SELECTION_SORT_MESSAGES,
} from "./selectionSortShared";
import { useAppSettings } from "./ThemeContext";

type SelectionItem = {
  id: string;
  value: number;
};

type SelectionStepKind =
  | "ready"
  | "init"
  | "scan"
  | "update"
  | "select"
  | "swap"
  | "pass"
  | "complete";

type SelectionStep = {
  kind: SelectionStepKind;
  items: SelectionItem[];
  activeIndices: number[];
  boundaryIndex: number;
  scanIndex: number | null;
  minIndex: number | null;
  swapSourceIndex: number | null;
  sortedCount: number;
  comparisons: number;
  swaps: number;
  didSwap: boolean;
  decision: "update" | "keep" | null;
  codeLine: number;
  message: string;
};

type ItemView = {
  container: Container;
  bar: Graphics;
  valueLabel: Text;
  markerLabel: Text;
};

type Feedback = {
  tone: "success" | "retry";
  message: string;
};

type DragState = {
  id: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
};

type StageLayout = {
  barWidth: number;
  gap: number;
  startX: number;
  floorY: number;
};

type Tween = {
  view: ItemView;
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
  elapsed: number;
  duration: number;
};

type MonacoCodeEditor = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

const SPEED_OPTIONS = [
  { label: "慢速", delay: 1100 },
  { label: "标准", delay: 720 },
  { label: "快速", delay: 380 },
];

const BAR_DEFAULT = 0x38bdf8;
const BAR_DEFAULT_STROKE = 0xbae6fd;
const BAR_SCAN = 0xeab308;
const BAR_SCAN_STROKE = 0xfde68a;
const BAR_MIN = 0x8b5cf6;
const BAR_MIN_STROKE = 0xddd6fe;
const BAR_SWAP = 0xf97316;
const BAR_SWAP_STROKE = 0xfdba74;
const BAR_SORTED = 0x16a34a;
const BAR_SORTED_STROKE = 0xbbf7d0;
const TARGET_STROKE = 0x38bdf8;
const MUTED_COLOR = 0xcbd5e1;

function cloneItems(items: SelectionItem[]) {
  return items.map((item) => ({ ...item }));
}

function createItems(values: readonly number[]) {
  return values.map((value, index) => ({
    id: `selection-v2-item-${index}`,
    value,
  }));
}

function generateRandomValues() {
  return Array.from({ length: 5 }, () => 10 + Math.floor(Math.random() * 89));
}

function makeStep(
  kind: SelectionStepKind,
  items: SelectionItem[],
  options: Omit<SelectionStep, "kind" | "items">,
): SelectionStep {
  return { kind, items: cloneItems(items), ...options };
}

export function buildSelectionSteps(initialItems: SelectionItem[]): SelectionStep[] {
  const items = cloneItems(initialItems);
  const steps: SelectionStep[] = [
    makeStep("ready", items, {
      activeIndices: [],
      boundaryIndex: 0,
      scanIndex: null,
      minIndex: null,
      swapSourceIndex: null,
      sortedCount: 0,
      comparisons: 0,
      swaps: 0,
      didSwap: false,
      decision: null,
      codeLine: 1,
      message: SELECTION_SORT_MESSAGES.ready,
    }),
  ];

  let comparisons = 0;
  let swaps = 0;

  for (let boundaryIndex = 0; boundaryIndex < items.length - 1; boundaryIndex += 1) {
    let minIndex = boundaryIndex;

    steps.push(
      makeStep("init", items, {
        activeIndices: [boundaryIndex],
        boundaryIndex,
        scanIndex: null,
        minIndex,
        swapSourceIndex: null,
        sortedCount: boundaryIndex,
        comparisons,
        swaps,
        didSwap: false,
        decision: null,
        codeLine: 2,
        message: SELECTION_SORT_MESSAGES.init,
      }),
    );

    for (let scanIndex = boundaryIndex + 1; scanIndex < items.length; scanIndex += 1) {
      comparisons += 1;
      const decision = items[scanIndex].value < items[minIndex].value ? "update" : "keep";
      steps.push(
        makeStep("scan", items, {
          activeIndices: [minIndex, scanIndex],
          boundaryIndex,
          scanIndex,
          minIndex,
          swapSourceIndex: null,
          sortedCount: boundaryIndex,
          comparisons,
          swaps,
          didSwap: false,
          decision,
          codeLine: 4,
          message: SELECTION_SORT_MESSAGES.scan,
        }),
      );

      if (decision === "update") {
        minIndex = scanIndex;
        steps.push(
          makeStep("update", items, {
            activeIndices: [boundaryIndex, minIndex],
            boundaryIndex,
            scanIndex,
            minIndex,
            swapSourceIndex: null,
            sortedCount: boundaryIndex,
            comparisons,
            swaps,
            didSwap: false,
            decision: null,
            codeLine: 5,
            message: SELECTION_SORT_MESSAGES.update,
          }),
        );
      }
    }

    steps.push(
      makeStep("select", items, {
        activeIndices: [boundaryIndex, minIndex],
        boundaryIndex,
        scanIndex: null,
        minIndex,
        swapSourceIndex: null,
        sortedCount: boundaryIndex,
        comparisons,
        swaps,
        didSwap: false,
        decision: null,
        codeLine: 8,
        message: SELECTION_SORT_MESSAGES.select,
      }),
    );

    const swapSourceIndex = minIndex;
    const didSwap = minIndex !== boundaryIndex;
    if (didSwap) {
      [items[boundaryIndex], items[minIndex]] = [items[minIndex], items[boundaryIndex]];
      swaps += 1;
    }

    steps.push(
      makeStep("swap", items, {
        activeIndices: didSwap ? [boundaryIndex, swapSourceIndex] : [boundaryIndex],
        boundaryIndex,
        scanIndex: null,
        minIndex: boundaryIndex,
        swapSourceIndex: didSwap ? swapSourceIndex : null,
        sortedCount: boundaryIndex,
        comparisons,
        swaps,
        didSwap,
        decision: null,
        codeLine: 8,
        message: didSwap ? SELECTION_SORT_MESSAGES.swap : SELECTION_SORT_MESSAGES.confirmInPlace,
      }),
    );

    steps.push(
      makeStep("pass", items, {
        activeIndices: [],
        boundaryIndex: Math.min(boundaryIndex + 1, items.length - 1),
        scanIndex: null,
        minIndex: null,
        swapSourceIndex: null,
        sortedCount: boundaryIndex + 1,
        comparisons,
        swaps,
        didSwap: false,
        decision: null,
        codeLine: 1,
        message: SELECTION_SORT_MESSAGES.pass,
      }),
    );
  }

  steps.push(
    makeStep("complete", items, {
      activeIndices: [],
      boundaryIndex: Math.max(0, items.length - 1),
      scanIndex: null,
      minIndex: null,
      swapSourceIndex: null,
      sortedCount: items.length,
      comparisons,
      swaps,
      didSwap: false,
      decision: null,
      codeLine: 1,
      message: SELECTION_SORT_MESSAGES.complete,
    }),
  );

  return steps;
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

function getItemColors(step: SelectionStep, index: number) {
  const isScanCandidate = step.kind === "scan" && step.scanIndex === index;
  const isSwap = step.kind === "swap" && step.activeIndices.includes(index);
  const isMin = step.minIndex === index && ["init", "scan", "update", "select"].includes(step.kind);
  const isSorted = index < step.sortedCount || step.kind === "complete";

  if (isSwap) {
    return { fill: BAR_SWAP, stroke: BAR_SWAP_STROKE };
  }
  if (isScanCandidate) {
    return { fill: BAR_SCAN, stroke: BAR_SCAN_STROKE };
  }
  if (isMin) {
    return { fill: BAR_MIN, stroke: BAR_MIN_STROKE };
  }
  if (isSorted) {
    return { fill: BAR_SORTED, stroke: BAR_SORTED_STROKE };
  }
  return { fill: BAR_DEFAULT, stroke: BAR_DEFAULT_STROKE };
}

function drawStage(
  app: Application,
  step: SelectionStep,
  views: Map<string, ItemView>,
  targets: Map<string, { x: number; y: number }>,
  interactionEnabled: boolean,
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
      const markerLabel = new Text("", {
        fontFamily: "Microsoft YaHei",
        fontSize: 15,
        fontWeight: "bold",
        fill: 0xffffff,
      });
      container.addChild(bar);
      container.addChild(valueLabel);
      container.addChild(markerLabel);
      app.stage.addChild(container);
      view = { container, bar, valueLabel, markerLabel };
      views.set(item.id, view);
    }

    const pos = positions[index];
    const colors = getItemColors(step, index);
    const prev = prevPositions.get(item.id);
    const preservedDropPosition =
      pendingDropPosition?.id === item.id && step.kind === "select" && !interactionEnabled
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

    const markers: string[] = [];
    if (step.boundaryIndex === index && step.kind !== "complete") markers.push("i");
    if (step.scanIndex === index) markers.push("j");
    if (step.minIndex === index && ["init", "scan", "update", "select"].includes(step.kind)) {
      markers.push("最小");
    }
    view.markerLabel.text = markers.join("  ");
    view.markerLabel.x = -view.markerLabel.width / 2;
    view.markerLabel.y = -pos.barHeight / 2 - 56;
    view.markerLabel.style.fill = step.minIndex === index ? (isLight ? 0x7c3aed : 0xddd6fe) : (isLight ? 0x64748b : MUTED_COLOR);

    view.container.alpha = interactionEnabled ? 1 : 0.86;
    view.container.scale.set(1);

    if (preservedDropPosition) {
      view.container.x = preservedDropPosition.x;
      view.container.y = preservedDropPosition.y;
    } else if (prev && step.kind === "swap") {
      const moved = Math.abs(prev.x - pos.x) > 1 || Math.abs(prev.y - pos.y) > 1;
      if (moved) {
        tweens.push({
          view,
          fromX: prev.x,
          toX: pos.x,
          fromY: prev.y,
          toY: pos.y,
          elapsed: 0,
          duration: 520,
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

    if (interactionEnabled && step.activeIndices.includes(index)) {
      view.container.scale.set(1.06);
    }

    targets.set(item.id, { x: pos.x, y: pos.y });
    prevPositions.set(item.id, preservedDropPosition ?? { x: pos.x, y: pos.y });
  });

  views.forEach((view, id) => {
    if (!step.items.some((item) => item.id === id)) {
      app.stage.removeChild(view.container);
      views.delete(id);
      prevPositions.delete(id);
    }
  });

  glow.clear();
  const glowAlpha = 0.35 + 0.2 * Math.sin((Date.now() / 240) * 2.4);

  if (step.kind === "select" && step.minIndex !== null) {
    const target = positions[step.boundaryIndex];
    glow.roundRect(
      target.x - layout.barWidth / 2 - 8,
      target.y - positions[step.boundaryIndex].barHeight / 2 - 8,
      layout.barWidth + 16,
      positions[step.boundaryIndex].barHeight + 16,
      16,
    );
    glow.stroke({ color: TARGET_STROKE, width: 4, alpha: glowAlpha });
    if (step.minIndex !== step.boundaryIndex) {
      const source = positions[step.minIndex];
      glow.moveTo(source.x, source.y);
      glow.lineTo(target.x, target.y);
      glow.stroke({ color: BAR_SWAP, width: 4, alpha: 0.7 });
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
      if (progress < 1) done = false;
    }
    if (done) {
      tweens.length = 0;
      app.ticker.remove(tickerFn);
    }
  };
  if (tweens.length > 0) app.ticker.add(tickerFn);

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
          if (origin !== undefined) view.container.y = origin;
        });
        return;
      }
      let itemIndex = 0;
      views.forEach((view, id) => {
        const origin = originals.get(id);
        if (origin === undefined) return;
        view.container.y = origin - Math.abs(Math.sin(elapsed / 90 + itemIndex * 0.7)) * 14;
        itemIndex += 1;
      });
    };
    app.ticker.add(bounceFn);
  }
}

type InteractiveSelectionSortV2Props = {
  initialValues?: readonly number[];
  onComplete?: () => void;
};

export default function InteractiveSelectionSortV2({
  initialValues = SELECTION_SORT_DEMO_VALUES,
  onComplete,
}: InteractiveSelectionSortV2Props) {
  const { settings } = useAppSettings();
  const [initialItems, setInitialItems] = useState<SelectionItem[]>(() => createItems(initialValues));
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
  const [codeEditorHeight, setCodeEditorHeight] = useState(() => SELECTION_SORT_CODE_LINES.length * 18 + 18);
  const codeContentSizeDisposableRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    setSpeedDelay(defaultSpeedDelay);
  }, [defaultSpeedDelay]);

  const steps = useMemo(() => buildSelectionSteps(initialItems), [initialItems]);
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];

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
  const currentScan =
    currentStep.kind === "scan" && currentStep.scanIndex !== null && currentStep.minIndex !== null
      ? {
          candidate: currentStep.items[currentStep.scanIndex],
          minimum: currentStep.items[currentStep.minIndex],
        }
      : null;

  useEffect(() => {
    const host = canvasMountRef.current;
    if (!host) return;
    const app = new Application();
    appRef.current = app;
    let disposed = false;
    let initialized = false;

    const resize = () => {
      if (!initialized) return;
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

    void init();
    window.addEventListener("resize", resize);
    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      viewsRef.current.clear();
      targetsRef.current.clear();
      if (initialized) {
        if (app.canvas.parentNode === host) host.removeChild(app.canvas);
        app.destroy();
      }
    };
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const resetWithValues = useCallback(
    (values: number[]) => {
      clearTimers();
      setInitialItems(createItems(values));
      setCustomInput(values.join(", "));
      setStepIndex(0);
      setIsPlaying(false);
      setIsResolving(false);
      setFeedback(null);
      setInputError("");
      dragStateRef.current = null;
      pendingDropPositionRef.current = null;
      tweensRef.current.length = 0;
      prevPositionsRef.current.clear();
      setDraggingItemId(null);
    },
    [clearTimers],
  );

  const resetCurrent = useCallback(() => {
    clearTimers();
    setStepIndex(0);
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
    dragStateRef.current = null;
    pendingDropPositionRef.current = null;
    tweensRef.current.length = 0;
    prevPositionsRef.current.clear();
    setDraggingItemId(null);
  }, [clearTimers]);

  const advanceAfter = useCallback(
    (nextIndex: number, delay: number, keepPlaying = isPlaying) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setStepIndex(Math.min(steps.length - 1, nextIndex));
          setIsResolving(false);
          setFeedback(null);
          if (!keepPlaying) setIsPlaying(false);
        }, delay),
      );
    },
    [isPlaying, steps.length],
  );

  const resolveScan = useCallback(
    (choice: "update" | "keep") => {
      if (currentStep.kind !== "scan" || isResolving || !currentStep.decision) return;
      const correct = choice === currentStep.decision;
      if (!correct) {
        clearTimers();
        setFeedback({ tone: "retry", message: SELECTION_SORT_MESSAGES.retryScan });
        timersRef.current.push(window.setTimeout(() => setFeedback(null), 1800));
        return;
      }

      clearTimers();
      setIsResolving(true);
      setFeedback({ tone: "success", message: currentStep.decision === "update" ? SELECTION_SORT_MESSAGES.successScan : SELECTION_SORT_MESSAGES.keep });
      advanceAfter(stepIndex + 1, currentStep.decision === "update" ? 430 : 300);
    },
    [advanceAfter, clearTimers, currentStep, isResolving, stepIndex],
  );

  const resolveSelection = useCallback(
    (itemId?: string, isAuto = false) => {
      if (currentStep.kind !== "select" || isResolving || (!isAuto && isPlaying) || currentStep.minIndex === null) return;
      const selectedItem = currentStep.items[currentStep.minIndex];
      const inPlace = currentStep.minIndex === currentStep.boundaryIndex;
      if (inPlace && itemId) {
        clearTimers();
        setIsResolving(false);
        setFeedback({ tone: "retry", message: SELECTION_SORT_MESSAGES.retryInPlaceDrag });
        timersRef.current.push(window.setTimeout(() => setFeedback(null), 1800));
        return;
      }
      if (!inPlace && itemId !== selectedItem.id) {
        clearTimers();
        setFeedback({ tone: "retry", message: SELECTION_SORT_MESSAGES.retryDrag });
        timersRef.current.push(window.setTimeout(() => setFeedback(null), 1800));
        return;
      }

      setIsResolving(true);
      setFeedback({ tone: "success", message: inPlace ? SELECTION_SORT_MESSAGES.confirmInPlace : SELECTION_SORT_MESSAGES.successDrag });
      advanceAfter(stepIndex + 1, inPlace ? 420 : 180);
      if (isAuto) return;
      if (!inPlace) {
        timersRef.current.push(
          window.setTimeout(() => {
            setStepIndex(Math.min(steps.length - 1, stepIndex + 2));
            setIsResolving(false);
            setFeedback(null);
          }, 980),
        );
      } else {
        timersRef.current.push(
          window.setTimeout(() => {
            setStepIndex(Math.min(steps.length - 1, stepIndex + 2));
            setIsResolving(false);
            setFeedback(null);
          }, 760),
        );
      }
    },
    [advanceAfter, clearTimers, currentStep, isPlaying, isResolving, stepIndex, steps.length],
  );

  const handleDrop = useCallback(
    (itemId: string, releaseClientX: number, releaseClientY: number, originX: number, originY: number) => {
      if (currentStep.kind !== "select" || currentStep.minIndex === null) return;
      const stageRect = canvasMountRef.current?.getBoundingClientRect();
      const releaseX = releaseClientX - (stageRect?.left ?? 0);
      const releaseY = releaseClientY - (stageRect?.top ?? 0);
      const targetItem = currentStep.items[currentStep.boundaryIndex];
      const target = targetsRef.current.get(targetItem.id);
      const sourceItem = currentStep.items[currentStep.minIndex];
      const sourceIsCorrect = itemId === sourceItem.id;
      const threshold = Math.max(48, stageRect ? stageRect.width / currentStep.items.length / 2 : 60);
      const inTarget = Boolean(
        target && Math.abs(releaseX - target.x) <= threshold && Math.abs(releaseY - target.y) <= 115,
      );

      if (!sourceIsCorrect || !inTarget) {
        const view = viewsRef.current.get(itemId);
        if (view) {
          view.container.x = originX;
          view.container.y = originY;
        }
        clearTimers();
        setFeedback({ tone: "retry", message: sourceIsCorrect ? SELECTION_SORT_MESSAGES.retryDrag : "先拖动标着最小的方块。" });
        timersRef.current.push(window.setTimeout(() => setFeedback(null), 1800));
        return;
      }

      if (sourceIsCorrect && currentStep.minIndex === currentStep.boundaryIndex) {
        const view = viewsRef.current.get(itemId);
        if (view) {
          view.container.x = originX;
          view.container.y = originY;
        }
        resolveSelection(itemId);
        return;
      }

      const view = viewsRef.current.get(itemId);
      if (view) {
        pendingDropPositionRef.current = {
          id: itemId,
          x: view.container.x,
          y: view.container.y,
        };
      }
      resolveSelection(itemId);
    },
    [clearTimers, currentStep, resolveSelection],
  );

  const beginDrag = useCallback(
    (itemId: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (currentStep.kind !== "select" || currentStep.minIndex === null || isResolving || isPlaying) return;
      const view = viewsRef.current.get(itemId);
      if (!view) return;
      dragStateRef.current = {
        id: itemId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: view.container.x,
        originY: view.container.y,
      };
      setDraggingItemId(itemId);
      view.container.scale.set(1.12);
      view.container.alpha = 1;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [currentStep.kind, currentStep.minIndex, isPlaying, isResolving],
  );

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const view = viewsRef.current.get(drag.id);
    if (!view) return;
    view.container.x = drag.originX + event.clientX - drag.startClientX;
    view.container.y = drag.originY + event.clientY - drag.startClientY;
  }, []);

  const handlePointerCancel = useCallback(() => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const view = viewsRef.current.get(drag.id);
    if (view) {
      view.container.x = drag.originX;
      view.container.y = drag.originY;
      view.container.scale.set(1.06);
      view.container.alpha = 1;
    }
    dragStateRef.current = null;
    setDraggingItemId(null);
  }, []);

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      setDraggingItemId(null);
      const view = viewsRef.current.get(drag.id);
      if (view) {
        view.container.scale.set(1.06);
        view.container.alpha = 1;
      }
      handleDrop(drag.id, event.clientX, event.clientY, drag.originX, drag.originY);
    },
    [handleDrop],
  );

  useEffect(() => {
    const app = appRef.current;
    if (!app || !stageReady) return;
    const isLight = settings.theme === "light";
    app.renderer.background.color = isLight ? 0xf8faff : 0x0f172a;
    drawStage(
      app,
      currentStep,
      viewsRef.current,
      targetsRef.current,
      !isResolving && !isPlaying,
      tweensRef.current,
      prevPositionsRef.current,
      pendingDropPositionRef.current,
      glowRef.current,
      isLight,
    );
    if (currentStep.kind === "swap") pendingDropPositionRef.current = null;
  }, [currentStep, isPlaying, isResolving, feedback, stageReady, settings.theme]);

  useEffect(() => {
    if (!isPlaying || isResolving || currentStep.kind === "complete") return;
    if (currentStep.kind === "scan") {
      const timer = window.setTimeout(() => {
        if (currentStep.decision) resolveScan(currentStep.decision);
      }, speedDelay);
      return () => window.clearTimeout(timer);
    }
    if (currentStep.kind === "select") {
      const timer = window.setTimeout(() => {
        if (currentStep.minIndex !== null) {
          if (currentStep.minIndex !== currentStep.boundaryIndex) {
            const selected = currentStep.items[currentStep.minIndex];
            const view = viewsRef.current.get(selected.id);
            if (view) {
              pendingDropPositionRef.current = { id: selected.id, x: view.container.x, y: view.container.y };
            }
          }
          resolveSelection(currentStep.items[currentStep.minIndex].id, true);
        }
      }, speedDelay);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      const nextIndex = Math.min(steps.length - 1, stepIndex + 1);
      setStepIndex(nextIndex);
      if (nextIndex === steps.length - 1) setIsPlaying(false);
    }, speedDelay);
    return () => window.clearTimeout(timer);
  }, [currentStep, isPlaying, isResolving, resolveScan, resolveSelection, speedDelay, steps.length]);

  const stepForward = () => {
    clearTimers();
    setIsResolving(false);
    setFeedback(null);
    setStepIndex((current) => Math.min(steps.length - 1, current + 1));
  };

  const stepBack = () => {
    clearTimers();
    setIsPlaying(false);
    setIsResolving(false);
    setFeedback(null);
    pendingDropPositionRef.current = null;
    setStepIndex((current) => Math.max(0, current - 1));
  };

  const toggleDemo = () => {
    clearTimers();
    setIsResolving(false);
    setFeedback(null);
    if (!isPlaying && currentStep.kind === "complete") setStepIndex(0);
    setIsPlaying((current) => !current);
  };

  const startLesson = () => {
    clearTimers();
    setFeedback(null);
    setStepIndex((current) => Math.min(steps.length - 1, current + 1));
  };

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
      setInputError("每个数字都需要是 1～99 的整数。");
      return;
    }
    resetWithValues(values);
  };

  const handleKeyboard = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return;
    if (event.key === " ") {
      event.preventDefault();
      toggleDemo();
    } else if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      resetCurrent();
    }
  };

  const prompt = feedback?.message ?? (isPlaying ? SELECTION_SORT_MESSAGES.demoPlaying : currentStep.message);
  const promptTone = feedback?.tone ?? (currentStep.kind === "complete" ? "success" : "neutral");
  const maxRound = Math.max(1, steps.filter((step) => step.kind === "init").length);
  const currentRound = Math.min(maxRound, currentStep.boundaryIndex + 1);
  const hitTargetLayout =
    stageSize.width > 0 ? getStageLayout(stageSize.width, stageSize.height, currentStep.items.length) : null;
  const selectableIndex = currentStep.kind === "select" ? currentStep.minIndex : null;
  const selectableItem = selectableIndex !== null ? currentStep.items[selectableIndex] : null;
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
    if (!editor || !monaco || !codeEditorMounted) return;
    const activeLine = Math.min(Math.max(currentStep.codeLine, 1), SELECTION_SORT_CODE_LINES.length);
    codeDecorationIdsRef.current = editor.deltaDecorations(codeDecorationIdsRef.current, [
      {
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: {
          isWholeLine: true,
          className: "selection-v2-monaco-active-line",
          lineNumberClassName: "selection-v2-monaco-active-line-number",
          linesDecorationsClassName: "selection-v2-monaco-active-gutter",
        },
      },
    ]);
    editor.revealLineInCenterIfOutsideViewport(activeLine);
  }, [codeEditorMounted, currentStep.codeLine]);

  return (
    <section
      className="bubble-v2-lab selection-v2-lab"
      aria-label="选择排序互动实验（儿童友好版）"
      onKeyDown={handleKeyboard}
      tabIndex={0}
    >
      <header className="bubble-v2-head selection-v2-head">
        <strong>选择排序 · 互动</strong>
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

      <div className="bubble-v2-rounds selection-v2-rounds" aria-label={`选择排序第 ${currentRound} 轮`}>
        {Array.from({ length: maxRound }, (_, index) => {
          const round = index + 1;
          const done = currentStep.sortedCount > index || currentStep.kind === "complete";
          const active = currentRound === round && !done;
          return (
            <span className={`bubble-v2-round-dot ${done ? "done" : ""} ${active ? "active" : ""}`} key={round}>
              {done ? "✓" : round}
            </span>
          );
        })}
        <span className="bubble-v2-round-label">
          第 {currentRound} 轮 · 比较 {currentStep.comparisons} 次 · 交换 {currentStep.swaps} 次
        </span>
      </div>

      <p className={`bubble-v2-prompt bubble-v2-prompt-${promptTone} selection-v2-prompt`} aria-live="polite">
        {prompt}
      </p>

      <div className="bubble-v2-workspace selection-v2-workspace">
        <div className="bubble-v2-interaction selection-v2-interaction">
          <div className="selection-v2-legend" aria-label="标记说明">
            <span><b className="selection-v2-key boundary">i</b> 当前目标</span>
            <span><b className="selection-v2-key scan">j</b> 正在查看</span>
            <span><Crown size={16} /> 当前最小</span>
          </div>
          <div className="pixi-stage-host bubble-v2-stage selection-v2-stage" role="application" aria-label={prompt}>
            <div className="pixi-canvas-mount" ref={canvasMountRef} />
            {!stageReady && <div className="pixi-stage-loading">正在准备互动…</div>}
            {!isPlaying && !isResolving && currentStep.kind === "select" && selectableIndex !== null && selectableItem && hitTargetLayout && (
              <button
                type="button"
                className={`bubble-v2-hit-target selection-v2-hit-target ${draggingItemId === selectableItem.id ? "dragging" : ""}`}
                aria-label={`拖动最小值 ${selectableItem.value}`}
                onPointerDown={(event) => beginDrag(selectableItem.id, event)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onClick={(event) => {
                  if (event.detail === 0) resolveSelection(selectableItem.id);
                }}
                style={{
                  width: `${hitTargetLayout.barWidth + 18}px`,
                  height: `${
                    48 +
                    (selectableItem.value / Math.max(...currentStep.items.map((entry) => entry.value))) *
                      (Math.min(176, stageSize.height - 175) - 48) +
                    18
                  }px`,
                  left: `${hitTargetLayout.startX + selectableIndex * (hitTargetLayout.barWidth + hitTargetLayout.gap)}px`,
                  top: `${
                    hitTargetLayout.floorY -
                    (48 +
                      (selectableItem.value / Math.max(...currentStep.items.map((entry) => entry.value))) *
                        (Math.min(176, stageSize.height - 175) - 48)) -
                    9
                  }px`,
                }}
              />
            )}
          </div>

          {currentStep.kind === "scan" && currentScan && (
            <div className="selection-v2-decision" aria-label="选择扫描判断">
              <span>
                {currentScan.candidate.value} 和 {currentScan.minimum.value}，哪个更小？
              </span>
              <div>
                <button type="button" disabled={isResolving || isPlaying} onClick={() => resolveScan("update")}>
                  {currentScan.candidate.value} 更小，更新
                </button>
                <button type="button" disabled={isResolving || isPlaying} onClick={() => resolveScan("keep")}>
                  保持 {currentScan.minimum.value}
                </button>
              </div>
            </div>
          )}

          {currentStep.kind === "select" && currentStep.minIndex === currentStep.boundaryIndex && !isResolving && (
            <div className="selection-v2-decision selection-v2-in-place" role="status">
              <span>最小值已经在目标位置。</span>
              <button type="button" onClick={() => resolveSelection()}>确认放好</button>
            </div>
          )}

          <div className="bubble-v2-actions selection-v2-actions" aria-label="互动控制">
            <button type="button" onClick={stepBack} aria-label="上一步">
              <SkipBack size={20} />
              上一步
            </button>
            <button type="button" onClick={stepForward} aria-label="下一步">
              下一步
              <SkipForward size={20} />
            </button>
            <button type="button" className="bubble-v2-primary" onClick={currentStep.kind === "ready" ? startLesson : toggleDemo}>
              {isPlaying ? <Pause size={22} /> : <Play size={22} />}
              {isPlaying ? "暂停演示" : currentStep.kind === "ready" ? "开始" : "观看演示"}
            </button>
            <button type="button" onClick={resetCurrent} aria-label="重新开始">
              <RotateCcw size={20} />
              重新开始
            </button>
          </div>

          <div className={`bubble-v2-feedback ${feedback?.tone ?? ""}`} aria-live="polite">
            {feedback ? (
              <strong>{feedback.message}</strong>
            ) : currentStep.kind === "scan" ? (
              <span>扫描时只更新最小值标记，不交换方块。</span>
            ) : currentStep.kind === "select" ? (
              <span>{currentStep.minIndex === currentStep.boundaryIndex ? "确认后进入下一轮。" : "把紫色最小值拖到蓝色目标。"}</span>
            ) : currentStep.kind === "complete" ? (
              <strong>你亲手完成了选择排序！</strong>
            ) : (
              <span>{currentStep.message}</span>
            )}
          </div>
        </div>

        {codeOpen && (
          <div className="bubble-v2-code selection-v2-code" aria-label="C++ 选择排序代码" data-active-code-line={currentStep.codeLine}>
            <div className="bubble-v2-code-label">代码正在做什么（黄色高亮行）</div>
            <div className="bubble-v2-monaco-editor">
              <Editor
                height={codeEditorHeight}
                language="cpp"
                theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
                value={SELECTION_SORT_CODE_LINES.join("\n")}
                loading={null}
                options={{
                  automaticLayout: true,
                  ariaLabel: "选择排序 C++ 代码",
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
                  <button type="button" className={speedDelay === option.delay ? "active" : ""} key={option.label} onClick={() => setSpeedDelay(option.delay)}>
                    {option.label}
                  </button>
                ))}
              </div>
              <label className="bubble-v2-custom-input">
                <span>换一组数字（2～8 个）</span>
                <input
                  aria-label="自定义选择排序数字"
                  value={customInput}
                  onChange={(event) => setCustomInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") applyCustomValues();
                  }}
                  placeholder="例如：58, 24, 76"
                />
                <button type="button" onClick={applyCustomValues}>应用</button>
              </label>
              {inputError && <p className="bubble-v2-input-error">{inputError}</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
