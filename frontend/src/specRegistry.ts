import { createBubbleSortSpec } from "./bubbleSortSpec";
import { BUBBLE_SORT_DEMO_VALUES } from "./bubbleSortShared";
import { createBfsLevelExpansionSpec, BFS_LEVEL_EXPANSION_NODES, BFS_LEVEL_EXPANSION_EDGES, BFS_LEVEL_EXPANSION_START } from "./bfsLevelExpansionSpec";
import { createClimbStairsSpec, CLIMB_STAIRS_N } from "./climbStairsSpec";
import { createRecursionSumSpec, RECURSION_SUM_N } from "./recursionSumSpec";
import { createGridBfsSpec } from "./gridBfsSpec";
import { createBigIntAdditionSpec } from "./bigIntAdditionSpec";
import { createActivitySelectionSpec } from "./activitySelectionSpec";
import type { InteractionRenderer, InteractionSpec } from "./interactionSpec";

export type SpecRegistryEntry = {
  /** 英文 slug，CLI 校验输出用。 */
  id: string;
  /** 中文显示名，SpecLab 卡片用。 */
  label: string;
  renderer: InteractionRenderer;
  make: () => InteractionSpec;
};

/**
 * 全部现有 spec 生成器的集中注册表。SpecLab 校验台与 CLI check_specs.ts 共用，
 * 新增 spec 只在这里登记一处。
 */
export const SPEC_REGISTRY: SpecRegistryEntry[] = [
  {
    id: "bubble-sort",
    label: "冒泡排序",
    renderer: "sequence",
    make: () => createBubbleSortSpec(BUBBLE_SORT_DEMO_VALUES),
  },
  {
    id: "bfs-level-expansion",
    label: "BFS 层序扩散",
    renderer: "graph",
    make: () => createBfsLevelExpansionSpec(BFS_LEVEL_EXPANSION_NODES, BFS_LEVEL_EXPANSION_EDGES, BFS_LEVEL_EXPANSION_START),
  },
  {
    id: "climb-stairs",
    label: "爬楼梯",
    renderer: "table",
    make: () => createClimbStairsSpec(CLIMB_STAIRS_N),
  },
  {
    id: "recursion-sum",
    label: "递归求和",
    renderer: "recursion",
    make: () => createRecursionSumSpec(RECURSION_SUM_N),
  },
  {
    id: "grid-bfs",
    label: "网格 BFS",
    renderer: "grid",
    make: () => createGridBfsSpec(),
  },
  {
    id: "bigint-addition",
    label: "大数加法",
    renderer: "numberArray",
    make: () => createBigIntAdditionSpec(),
  },
  {
    id: "activity-selection",
    label: "活动选择",
    renderer: "interval",
    make: () => createActivitySelectionSpec(),
  },
];
