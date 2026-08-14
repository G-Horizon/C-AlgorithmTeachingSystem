# 渲染器选择指南（renderer-selection）

读一道陌生题后，先决定"用哪个交互渲染器呈现思路"，再产出 `InteractionSpec`。选错模板是互动生产最常见的大返工，先选型、再写 spec。

## 决策流程

1. 先写整体思路（2~5 句孩子能听懂的话），标出**关键状态**（孩子在屏幕上要盯住的会变化的东西）。
2. 用下表按"关键状态的样子"选渲染器。
3. 拿不准时，列出 2~3 个候选，说明各自的取舍，再定一个。
4. 都不匹配时，**报告需要新增模板**，不要强行套版。

## 渲染器决策表

| 渲染器 | 关键状态长什么样 | 典型题面特征 | 合法 kind | 合法动作 expectedAction.type | 状态形状 | 代表 spec |
| --- | --- | --- | --- | --- | --- | --- |
| `sequence` 序列 | 一排数字/柱体，靠比较、交换、指针移动改变 | 排序、双指针、二分、滑动窗口、模拟 | `ready/compare/swap/pass/complete` | `swap` / `keep` / `select` | `items: {id,value}[]`（可选 `activeIndices/sortedFrom/sortedTo/pointers`） | `bubbleSortSpec` |
| `graph` 图 | 节点 + 边，按访问顺序逐个点亮，配队列 | BFS、DFS、最短路、拓扑排序 | `ready/visit/enqueue/dequeue/expand/complete` | `select` | `nodes: {id,label,x,y,neighbors}[]` + `queue: string[]` | `bfsLevelExpansionSpec` |
| `table` 表格 | 一行/一张表的格子逐个填值，值来自前面的格子 | 递推、DP、背包、LCS | `ready/init/fill/answer/complete` | `select` | `grid: TableCell[][]`（可选 `activeCell/sources`） | `climbStairsSpec` |
| `recursion` 递归 | 递归树 + 调用栈：向下调用压栈、向上返回弹栈 | 递归、回溯、分治树、汉诺塔 | `ready/call/return/complete` | `select` | `tree: {id,label,depth}[]` + `stack: string[]` | `recursionSumSpec` |
| `grid` 网格 | 二维格子/迷宫/三角格，格子逐个被访问染色 | 网格 BFS、迷宫 DFS、数塔、杨辉三角 | `ready/visit/enqueue/dequeue/expand/complete` | `select` | `cells: {id,row,col}[]` + `cols: number` | `gridBfsSpec` |
| `numberArray` 位数组 | 数字按位对齐排列，逐位计算并进/借位 | 高精度加减乘除、大数 | `ready/sum/write/complete` | `select` | `rows: {id,place}[][]`（每行一位数组） | `bigIntAdditionSpec` |
| `interval` 区间 | 时间轴/横条上的区间，逐个判定取舍 | 活动选择、区间覆盖、贪心 | `ready/decide/result/complete` | `select`（跳过用 `skip-<id>` 目标） | `intervals: {id,start,end}[]` + `maxTime: number` | `activitySelectionSpec` |

> 决策以"关键状态的样子"为准，不是以题面名字为准。例：同样是 BFS，普通图上用 `graph`，迷宫里用 `grid`；同样是求和，普通循环用 `sequence`，递归写法用 `recursion`。

## 用户动作契约（expectedAction.type，校验规则 11）

模板只实现了下表动作：**写错动作类型，用户无论怎么点/拖都会判定失败（retry），交互直接卡死**。这是自动生成最常翻车的地方，务必对照写：

| 动作 | 含义 | 用在 | 文案措辞 |
| --- | --- | --- | --- |
| `{ type: "select", target }` | 点击/轻点目标卡完成一步 | graph/table/recursion/grid/numberArray/interval；sequence 也可用（点柱子） | 用"点""选""访问"，如"点它右移" |
| `{ type: "swap", target }` | **拖拽 target 这张卡**向另一张活动卡换位 | sequence 排序/移位（target 就是要拖的那张卡，通常是 `activeIndices[0]`，也可以是新牌） | 用"拖"，如"把大的拖到右边""把新牌拖过去" |
| `{ type: "keep" }` | 什么都不做（这一对已排好） | sequence 比较步不需交换时 | 用"停""不动"，如"已排好，停在这" |

注意：
- **一个步骤只声明一种动作**；措辞必须与动作一致（写 `select` 就别说"拖"，写 `swap` 就别说"点"）。
- **sequence 没有 `drag` 动作**：`drag` 的 target 语义在历史产物里时而指"要拖的卡"、时而指"移过去的卡"，模板无法统一判定，一律改用 `swap`（`target` = 要拖的那张卡）。模板会把拖拽手势映射为 swap：拖 target 越过另一张卡即成功。
- sequence 的 `expectedAction` **只能放在 `kind="compare"` 的步骤上**（模板只在 compare 渲染命中区与按钮）；interval 的 `expectedAction` 只能放在 `kind="decide"` 上。其它渲染器不限 kind。
- interval 的"跳过"动作复用 `select`，目标写成 `skip-<id>`（模板的"跳过"按钮会发这个）。

## 状态形状（每步 `state` 都要满足，校验规则 7）

| 渲染器 | 必填 | 说明 |
| --- | --- | --- |
| sequence | `items`（每个含 `id`、`value`） | `activeIndices`/`sortedFrom`/`sortedTo`/`pointers` 可选 |

> **排序类要点**：已排序区在**右**（冒泡、选择）用 `sortedFrom`（`[sortedFrom, n)` 着色）；已排序区在**左**（插入）用 `sortedTo`（`[0, sortedTo)` 着色）。新牌/游标用 `pointers`（`{id,label,targetId}`）指向对应柱体，`activeIndices` 标当前比较对。插入排序的"新牌"要随着比较/移位一直指在手上那张牌上。

插入排序状态示例（每步都要带 `sortedTo`，越往后左侧完成绿越长）：

```ts
function state(items, active, sortedTo, keyId, cmp, move) {
  return { items: items.map(i => ({ ...i })), activeIndices: active, sortedTo,
           pointers: [{ id: "key", label: "新牌", targetId: keyId, color: "#f97316" }],
           meta: { "第": 轮次, "比较": cmp, "移动": move } };
}
```
| graph | `nodes`（每个含 `id`/`neighbors`）+ `queue` | 节点要有 `label`、`x`、`y` 供画布定位 |
| table | `grid`（二维数组，格子含 `id`/`row`/`col`） | `rowHeaders`/`colHeaders`/`activeCell`/`sources` 可选 |
| recursion | `tree`（每个含 `id`/`depth`）+ `stack` | `returnValues`/`activePath` 可选 |
| grid | `cells`（每个含 `id`/`row`/`col`）+ `cols` | `triangular`/`path`/`activeCell` 可选 |
| numberArray | `rows`（二维数组，数字位含 `id`/`place`） | `rowLabels`/`carry` 可选 |
| interval | `intervals`（每个含 `id`/`start`/`end`）+ `maxTime` | `selected`/`pointer` 可选 |

## 产出 Spec 的检查清单（对应 `specValidation.ts` 规则号）

写完后跑 `npx tsx scripts/check_specs.ts` 或打开 `/interactive/spec-lab` 校验：

1. 必填字段齐全（id/title/renderer/initialState/code/steps/controls）
2. `renderer` 是上表 7 个合法值之一
3. 首步 `kind === "ready"`，末步 `kind === "complete"`，steps 至少 2 步
4. 每步 `codeLine` 在代码行数范围内（1-based）
5. 每步 `message` 非空且 ≤20 字（**按字计数，不是字节**），动作化语言
6. 每步 `kind` 属于该渲染器的合法集合
7. 每步 `state` 满足上表状态形状
8. `activeTargets` 都能在该步状态的目标池里找到（用元素的 `id`）
9. 含 `expectedAction` 的步骤不是最后一步（操作后有推进）
10. 至少一步可交互（有 `expectedAction`）；文案不要用抽象术语
11. 每步 `expectedAction.type` 属于该渲染器的合法动作集（见上文"用户动作契约"表；写错类型交互会卡死）

## 产出 spec 生成器骨架（参照 `frontend/src/*Spec.ts`）

```ts
// 模式：CODE 常量 + 状态克隆 helper + createXxxSpec(参数) 纯函数
const CODE = [...].join("\n");
function cloneState(s: TState): TState { /* 深拷贝，避免步骤间共享引用 */ }
export function createXxxSpec(n: number = 默认值): InteractionSpec<TState> {  // ⚠ 参数必须有默认值！
  const steps = [];
  steps.push({ id: "ready", kind: "ready", state: snapshot(...), activeTargets: [], message: "…", codeLine: 1 });
  // …每步含 state 快照 / message(≤20字) / codeLine / 可选 expectedAction(类型对照契约表)
  steps.push({ id: "complete", kind: "complete", state: snapshot(...), activeTargets: [], message: "完成！…", codeLine: 9 });
  return { id, title, renderer: "<从决策表选>", initialState, code: CODE.join("\n"), steps, controls: { previous: true, next: true, autoplay: true, reset: true } };
}
```

注意：
- **`createXxxSpec` 的参数必须带默认值**（如 `values: readonly number[] = [...]`），因为产物预览页会用无参 `create()` 直接调用；参数必填会导致整个产物加载失败。
- 状态必须是**不可变快照**（每步克隆后再改），不能各步共享同一个可变对象。
