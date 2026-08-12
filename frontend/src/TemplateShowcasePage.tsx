import { useMemo } from "react";
import { createBubbleSortSpec } from "./bubbleSortSpec";
import { BUBBLE_SORT_DEMO_VALUES } from "./bubbleSortShared";
import { createBfsLevelExpansionSpec, BFS_LEVEL_EXPANSION_NODES, BFS_LEVEL_EXPANSION_EDGES, BFS_LEVEL_EXPANSION_START } from "./bfsLevelExpansionSpec";
import { createClimbStairsSpec, CLIMB_STAIRS_N } from "./climbStairsSpec";
import { createRecursionSumSpec, RECURSION_SUM_N } from "./recursionSumSpec";
import { createGridBfsSpec } from "./gridBfsSpec";
import { createBigIntAdditionSpec } from "./bigIntAdditionSpec";
import { createActivitySelectionSpec } from "./activitySelectionSpec";
import PixiSequenceInteractiveTemplate from "./PixiSequenceInteractiveTemplate";
import PixiGraphInteractiveTemplate from "./PixiGraphInteractiveTemplate";
import PixiTableInteractiveTemplate from "./PixiTableInteractiveTemplate";
import PixiRecursionInteractiveTemplate from "./PixiRecursionInteractiveTemplate";
import PixiGridInteractiveTemplate from "./PixiGridInteractiveTemplate";
import PixiNumberArrayInteractiveTemplate from "./PixiNumberArrayInteractiveTemplate";
import PixiIntervalInteractiveTemplate from "./PixiIntervalInteractiveTemplate";

type ShowcaseEntry = {
  title: string;
  renderer: string;
  covers: string;
  render: () => React.ReactNode;
};

function ShowcaseCard({ entry }: { entry: ShowcaseEntry }) {
  return (
    <section className="showcase-card">
      <header className="showcase-card-head">
        <div>
          <h3>{entry.title}</h3>
          <p className="showcase-card-renderer">{entry.renderer}</p>
        </div>
        <p className="showcase-card-covers">{entry.covers}</p>
      </header>
      <div className="showcase-card-body">{entry.render()}</div>
    </section>
  );
}

export default function TemplateShowcasePage() {
  const entries = useMemo<ShowcaseEntry[]>(() => {
    const sequenceSpec = createBubbleSortSpec(BUBBLE_SORT_DEMO_VALUES);
    const graphSpec = createBfsLevelExpansionSpec(BFS_LEVEL_EXPANSION_NODES, BFS_LEVEL_EXPANSION_EDGES, BFS_LEVEL_EXPANSION_START);
    const tableSpec = createClimbStairsSpec(CLIMB_STAIRS_N);
    const recursionSpec = createRecursionSumSpec(RECURSION_SUM_N);
    const gridSpec = createGridBfsSpec();
    const bigIntSpec = createBigIntAdditionSpec();
    const intervalSpec = createActivitySelectionSpec();

    return [
      {
        title: "序列模板 Sequence",
        renderer: "数组 / 柱体 / 双指针",
        covers: "排序、双指针、二分、滑动窗口",
        render: () => <PixiSequenceInteractiveTemplate spec={sequenceSpec} regenerateSpec={createBubbleSortSpec} codeDefaultOpen={false} />,
      },
      {
        title: "图模板 Graph",
        renderer: "节点 / 边 / 队列",
        covers: "BFS、DFS、最短路、拓扑",
        render: () => <PixiGraphInteractiveTemplate spec={graphSpec} codeDefaultOpen={false} />,
      },
      {
        title: "表格模板 Table",
        renderer: "表格 / 来源箭头",
        covers: "递推、DP、背包、LCS",
        render: () => <PixiTableInteractiveTemplate spec={tableSpec} codeDefaultOpen={false} />,
      },
      {
        title: "递归模板 Recursion",
        renderer: "递归树 / 调用栈",
        covers: "递归、回溯、分治树、汉诺塔",
        render: () => <PixiRecursionInteractiveTemplate spec={recursionSpec} codeDefaultOpen={false} />,
      },
      {
        title: "网格模板 Grid",
        renderer: "二维格子 / 迷宫 / 三角格",
        covers: "网格 BFS、迷宫 DFS、数塔、杨辉三角",
        render: () => <PixiGridInteractiveTemplate spec={gridSpec} codeDefaultOpen={false} />,
      },
      {
        title: "位数组模板 NumberArray",
        renderer: "对齐位 / 进位 / 借位",
        covers: "高精度加减乘除、大数",
        render: () => <PixiNumberArrayInteractiveTemplate spec={bigIntSpec} codeDefaultOpen={false} />,
      },
      {
        title: "区间模板 Interval",
        renderer: "时间轴 / 区间条",
        covers: "活动选择、区间覆盖、贪心",
        render: () => <PixiIntervalInteractiveTemplate spec={intervalSpec} codeDefaultOpen={false} />,
      },
    ];
  }, []);

  return (
    <main className="showcase-page">
      <header className="showcase-page-head">
        <p className="eyebrow">交互模板库 · 临时展示</p>
        <h2>7 个 PixiJS 富交互模板</h2>
        <p>每个模板点 <strong>"开始操作"</strong> 即可动手：点选、拖拽、填表都有；或点"观看演示"看自动运行。代码面板默认收起，可展开看高亮。</p>
      </header>
      <div className="showcase-list">
        {entries.map((entry) => (
          <ShowcaseCard key={entry.title} entry={entry} />
        ))}
      </div>
    </main>
  );
}
