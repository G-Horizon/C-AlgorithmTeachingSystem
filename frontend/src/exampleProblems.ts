// 自动生成：solve 模式内置例题（从题库挑选，覆盖不同算法类型）。
// 数据来源：frontend/src/data/curriculum.ts + problemStatements.ts。

export type ExampleProblem = {
  id: string;
  title: string;
  difficulty: "入门" | "基础" | "进阶";
  rendererHint: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  samples: Array<{ input: string; output: string }>;
};

export const EXAMPLE_PROBLEMS: ExampleProblem[] = [
  {
    "id": "bubble-sort-count",
    "title": "冒泡排序·统计交换",
    "difficulty": "基础",
    "rendererHint": "sequence（排序）",
    "statement": "给定 n 个整数，请按从小到大排序，并输出冒泡排序过程中发生的交换次数。",
    "inputFormat": "第一行一个整数 n。第二行包含 n 个整数。",
    "outputFormat": "第一行输出排序后的数组；第二行输出交换次数。",
    "constraints": "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    "samples": [
      {
        "input": "5\n5 1 4 2 8\n",
        "output": "1 2 4 5 8\n4\n"
      }
    ]
  },
  {
    "id": "insertion-sort-basic",
    "title": "插入排序·手写",
    "difficulty": "入门",
    "rendererHint": "sequence（排序）",
    "statement": "给定 n 个整数，请使用插入排序思想将它们按从小到大的顺序输出。",
    "inputFormat": "第一行一个整数 n。第二行包含 n 个整数。",
    "outputFormat": "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    "constraints": "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    "samples": [
      {
        "input": "5\n5 1 4 2 8\n",
        "output": "1 2 4 5 8\n"
      }
    ]
  },
  {
    "id": "recurrence-climb-stairs-basic",
    "title": "递推·爬楼梯",
    "difficulty": "入门",
    "rendererHint": "table（DP）",
    "statement": "有一条楼梯，你一次可以走 1 阶或 2 阶。请输出从第 0 阶走到第 n 阶的方法数。本题约定 f[0] = 1，表示什么都不走也是一种到达第 0 阶的方法。",
    "inputFormat": "一行一个整数 n。",
    "outputFormat": "输出走到第 n 阶的方法数。",
    "constraints": "0 <= n <= 45。答案可以用 long long 存储。",
    "samples": [
      {
        "input": "5\n",
        "output": "8\n"
      }
    ]
  },
  {
    "id": "recursion-sum-to-n",
    "title": "递归·求和",
    "difficulty": "基础",
    "rendererHint": "recursion（递归树）",
    "statement": "定义 sum(n)=n+sum(n-1)，用递归求 1 到 n 的整数和。",
    "inputFormat": "一行一个整数 n。",
    "outputFormat": "输出 1+2+...+n 的值。",
    "constraints": "1 <= n <= 10000，答案可用 long long 存储。",
    "samples": [
      {
        "input": "5\n",
        "output": "15\n"
      }
    ]
  },
  {
    "id": "greedy-activity-count",
    "title": "贪心·活动选择",
    "difficulty": "入门",
    "rendererHint": "interval（时间轴）",
    "statement": "给定 n 个半开活动区间 [start,end)。同一时刻只能参加一个活动，求最多能参加多少个。结束时刻等于下一个开始时刻不冲突。",
    "inputFormat": "第一行 n；随后 n 行每行 start 和 end。",
    "outputFormat": "输出最多活动数。",
    "constraints": "1 <= n <= 200000，-10^9 <= start < end <= 10^9。",
    "samples": [
      {
        "input": "5\n1 3\n2 5\n4 6\n6 7\n5 8\n",
        "output": "3\n"
      }
    ]
  },
  {
    "id": "bfs-graph-distances",
    "title": "BFS·无权图距离",
    "difficulty": "基础",
    "rendererHint": "graph（BFS）",
    "statement": "输出无向无权图中起点到每个节点的最少边数，不可达输出 -1。",
    "inputFormat": "第一行 n、m、start；之后 m 行为边。",
    "outputFormat": "输出 n 个距离。",
    "constraints": "1 <= n <= 200000。",
    "samples": [
      {
        "input": "6 5 1\n1 2\n1 3\n2 4\n3 5\n5 6\n",
        "output": "0 1 1 2 2 3\n"
      }
    ]
  },
  {
    "id": "bfs-grid-reachable-count",
    "title": "BFS·网格可达",
    "difficulty": "入门",
    "rendererHint": "grid（迷宫）",
    "statement": "从左上角出发，只走 . 格，统计上下左右可达格数；起点为墙输出 0。",
    "inputFormat": "第一行 n、m，之后 n 行网格。",
    "outputFormat": "输出可达格数。",
    "constraints": "1 <= n,m <= 1000。",
    "samples": [
      {
        "input": "3 4\n..#.\n.##.\n....\n",
        "output": "9\n"
      }
    ]
  }
];
