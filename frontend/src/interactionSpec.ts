export type InteractionRenderer = "sequence" | "graph" | "table";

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
  sortedFrom?: number;
  pointers?: Array<{ index: number; label: string }>;
  meta?: Record<string, string | number>;
};
