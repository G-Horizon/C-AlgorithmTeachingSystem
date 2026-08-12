export const INTERACTION_RENDERERS = [
  "sequence",
  "graph",
  "table",
  "recursion",
  "grid",
  "numberArray",
  "interval",
] as const;

export type InteractionRenderer = (typeof INTERACTION_RENDERERS)[number];

export type UserAction = {
  type: "keep" | "swap" | "select" | "drag";
  target?: string;
  source?: string;
};

export type InteractionStep<TState = unknown> = {
  id: string;
  kind: string;
  state: TState;
  activeTargets: string[];
  message: string;
  codeLine: number;
  expectedAction?: UserAction;
};

export type InteractionControls = {
  previous: boolean;
  next: boolean;
  autoplay: boolean;
  reset: boolean;
};

export type InteractionSpec<TState = unknown> = {
  id: string;
  title: string;
  renderer: InteractionRenderer;
  initialState: TState;
  code: string;
  steps: InteractionStep<TState>[];
  controls: InteractionControls;
};

export type SequenceItem = {
  id: string;
  value: number;
  label?: string;
};

export type SequenceState = {
  items: SequenceItem[];
  activeIndices?: number[];
  /** 右侧已排序区起点下标（[sortedFrom, n) 着色为完成绿，冒泡/选择用）。 */
  sortedFrom?: number;
  /** 左侧已排序区终点下标（[0, sortedTo) 着色为完成绿，插入排序用）。 */
  sortedTo?: number;
  pointers?: InteractionPointer[];
  meta?: Record<string, string | number>;
};

export type GraphNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  neighbors: string[];
  dist?: number;
};

export type GraphState = {
  nodes: GraphNode[];
  queue: string[];
  meta?: Record<string, string | number>;
};

export type TableCell = {
  id: string;
  row: number;
  col: number;
  label: string;
  value?: string;
  status?: "pending" | "active" | "source" | "computed" | "answer";
};

export type TableState = {
  grid: TableCell[][];
  rowHeaders?: string[];
  colHeaders?: string[];
  activeCell?: string;
  sources?: string[];
  meta?: Record<string, string | number>;
};

export type InteractionPointer = {
  id: string;
  label: string;
  targetId?: string;
  color?: string;
};

export type RecursionNode = {
  id: string;
  label: string;
  parent?: string;
  depth: number;
  status?: "pending" | "active" | "expanded" | "backtracked" | "done";
  value?: string;
};

export type RecursionState = {
  tree: RecursionNode[];
  stack: string[];
  activePath?: string[];
  returnValues?: Record<string, string>;
  pointers?: InteractionPointer[];
  meta?: Record<string, string | number>;
};

export type GridCell = {
  id: string;
  row: number;
  col: number;
  label?: string;
  value?: string;
  passable?: boolean;
  status?: "pending" | "active" | "visited" | "path" | "queued" | "source";
};

export type GridState = {
  cells: GridCell[];
  cols: number;
  triangular?: boolean;
  activeCell?: string;
  direction?: string;
  path?: string[];
  pointers?: InteractionPointer[];
  meta?: Record<string, string | number>;
};

export type NumberDigit = {
  id: string;
  place: number;
  value?: string;
  label?: string;
  carry?: string;
  status?: "pending" | "active" | "carry" | "borrow" | "result" | "done";
};

export type NumberArrayState = {
  rows: NumberDigit[][];
  rowLabels?: string[];
  activeDigits?: string[];
  carry?: string[];
  pointers?: InteractionPointer[];
  meta?: Record<string, string | number>;
};

export type IntervalItem = {
  id: string;
  start: number;
  end: number;
  label?: string;
  status?: "pending" | "active" | "selected" | "covered" | "rejected";
};

export type IntervalState = {
  intervals: IntervalItem[];
  maxTime: number;
  pointer?: string;
  selected?: string[];
  pointers?: InteractionPointer[];
  meta?: Record<string, string | number>;
};
