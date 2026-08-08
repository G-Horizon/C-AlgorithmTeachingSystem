// 自动生成：题目描述 / 输入输出格式 / 样例 / 数据范围。
// 数据来源：backend/app/content/*_problems.py（与判题测试点保持一致）。
// 如需修改，请同步更新后端内容文件后重新生成，避免与评测不一致。

export type ProblemSample = { input: string; output: string };

export type ProblemStatement = {
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  samples: ProblemSample[];
};

export const PROBLEM_STATEMENTS: Record<string, ProblemStatement> = {
  "bfs-graph-distances": {
    statement: "输出无向无权图中起点到每个节点的最少边数，不可达输出 -1。",
    inputFormat: "第一行 n、m、start；之后 m 行为边。",
    outputFormat: "输出 n 个距离。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "6 5 1\n1 2\n1 3\n2 4\n3 5\n5 6\n", output: "0 1 1 2 2 3\n" },
    ],
  },
  "bfs-graph-path": {
    statement: "无向图按边输入顺序扩展，输出从 1 到 n 的 BFS 最短路径，不可达输出 -1。",
    inputFormat: "第一行 n、m，之后 m 行为边。",
    outputFormat: "先输出步数，再输出路径。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "5 5\n1 2\n1 3\n2 4\n3 4\n4 5\n", output: "3\n1 2 4 5\n" },
    ],
  },
  "bfs-grid-reachable-count": {
    statement: "从左上角出发，只走 . 格，统计上下左右可达格数；起点为墙输出 0。",
    inputFormat: "第一行 n、m，之后 n 行网格。",
    outputFormat: "输出可达格数。",
    constraints: "1 <= n,m <= 1000。",
    samples: [
      { input: "3 4\n..#.\n.##.\n....\n", output: "9\n" },
    ],
  },
  "bfs-infection-time": {
    statement: "网格中 1 是初始感染点，每分钟感染上下左右相邻的 0，求全部感染所需时间。",
    inputFormat: "第一行 n、m，之后 n 行为 01 串。",
    outputFormat: "输出最少分钟数。",
    constraints: "1 <= n,m <= 1000，至少一个 1。",
    samples: [
      { input: "3 4\n1000\n0000\n0001\n", output: "3\n" },
    ],
  },
  "bfs-integer-transform": {
    statement: "整数 x 每步执行 x+1、x-1 或 2*x，状态限定在 [0,100000]，求最少操作数。",
    inputFormat: "一行 start 和 target。",
    outputFormat: "输出最少操作数。",
    constraints: "0 <= start,target <= 100000。",
    samples: [
      { input: "4 15\n", output: "3\n" },
    ],
  },
  "bfs-knight-reachable": {
    statement: "统计 n*n 棋盘上从给定位置出发，最短距离恰好为 k 的格子数。",
    inputFormat: "一行 n、sx、sy、k。",
    outputFormat: "输出格子数。",
    constraints: "1 <= n <= 1000。",
    samples: [
      { input: "8 1 1 1\n", output: "2\n" },
    ],
  },
  "bfs-knight-shortest": {
    statement: "骑士按国际象棋规则移动，求起点到终点的最少步数，不可达输出 -1。",
    inputFormat: "一行 n、sx、sy、tx、ty，坐标从 1 开始。",
    outputFormat: "输出最少步数。",
    constraints: "1 <= n <= 1000。",
    samples: [
      { input: "8 1 1 8 8\n", output: "6\n" },
    ],
  },
  "bfs-level-counts": {
    statement: "从无向图 1 号点 BFS，输出距离 0 到最大可达距离的节点数。",
    inputFormat: "第一行 n、m，之后 m 行为边。",
    outputFormat: "输出每层节点数。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7 6\n1 2\n1 3\n2 4\n2 5\n3 6\n6 7\n", output: "1 2 3 1\n" },
    ],
  },
  "bfs-lock-four-digits": {
    statement: "四位密码每步将任一位循环加减 1（0 与 9 相邻），不能进入禁用状态，求最少步数。",
    inputFormat: "第一行起点和终点；第二行 k；之后 k 行为禁用密码。",
    outputFormat: "输出最少步数，不可达为 -1。",
    constraints: "0 <= k <= 10000。",
    samples: [
      { input: "0000 0009\n0\n", output: "1\n" },
    ],
  },
  "bfs-maze-path": {
    statement: "从左上到右下按上、下、左、右扩展，输出确定的最短路径，不可达输出 -1。",
    inputFormat: "第一行 n、m，之后 n 行网格。",
    outputFormat: "先输出步数，再逐行输出 1-based 坐标。",
    constraints: "1 <= n,m <= 500。",
    samples: [
      { input: "2 2\n..\n..\n", output: "2\n1 1\n2 1\n2 2\n" },
    ],
  },
  "bfs-maze-shortest": {
    statement: "在 . 和 # 网格中上下左右移动，求左上到右下的最少步数，不可达输出 -1。",
    inputFormat: "第一行 n、m，之后 n 行网格。",
    outputFormat: "输出最少步数。",
    constraints: "1 <= n,m <= 1000。",
    samples: [
      { input: "3 4\n....\n.##.\n....\n", output: "5\n" },
    ],
  },
  "bfs-method-signals": {
    statement: "信号为 SHORTEST、LEVEL、REACH、ENUM、BACKTRACK。前三类优先 BFS，后两类优先 DFS，统计 BFS 类数量。",
    inputFormat: "第一行 n；之后 n 行为信号。",
    outputFormat: "输出 BFS 类任务数。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "5\nSHORTEST\nENUM\nLEVEL\nBACKTRACK\nREACH\n", output: "3\n" },
    ],
  },
  "bfs-modulo-shortest": {
    statement: "状态 x 每步变为 (x+1)%m 或 (2*x)%m，求 start 到 target 的最少步数。",
    inputFormat: "一行 m、start、target。",
    outputFormat: "输出最少步数。",
    constraints: "1 <= m <= 1000000。",
    samples: [
      { input: "10 3 8\n", output: "2\n" },
    ],
  },
  "bfs-nearest-source": {
    statement: "对 01 网格每个格输出到最近 1 格的曼哈顿距离。",
    inputFormat: "第一行 n、m，之后 n 行为 01 串。",
    outputFormat: "输出距离矩阵。",
    constraints: "1 <= n,m <= 1000，至少一个 1。",
    samples: [
      { input: "3 3\n000\n010\n000\n", output: "2 1 2\n1 0 1\n2 1 2\n" },
    ],
  },
  "bfs-number-line-shortest": {
    statement: "整数 x 每步变为 x-1、x+1 或 2*x，状态限于 [0,100000]，求最少步数。",
    inputFormat: "一行 start 和 target。",
    outputFormat: "输出最少步数。",
    constraints: "0 <= start,target <= 100000。",
    samples: [
      { input: "5 17\n", output: "4\n" },
    ],
  },
  "bfs-queue-commands": {
    statement: "维护整数队列。push x 入队；pop 输出并删除队首，队空输出 EMPTY；size 输出元素个数。",
    inputFormat: "第一行 q，之后 q 行各一条指令。",
    outputFormat: "按指令逐行输出。",
    constraints: "1 <= q <= 100000。",
    samples: [
      { input: "7\npush 3\npush 8\nsize\npop\npush 5\npop\npop\n", output: "2\n3\n8\n5\n" },
    ],
  },
  "bfs-round-robin": {
    statement: "n 个任务依次入队，每轮处理队首至多 quantum 时间；未完成就回到队尾。输出完成顺序。",
    inputFormat: "第一行 n 和 quantum；第二行 n 个处理时间。",
    outputFormat: "输出 1-based 任务编号。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "4 3\n5 2 7 3\n", output: "2 4 1 3\n" },
    ],
  },
  "bfs-unweighted-shortest": {
    statement: "输出无向无权图从 1 到 n 的最少边数，不可达输出 -1。",
    inputFormat: "第一行 n、m，之后 m 行为边。",
    outputFormat: "输出一个整数。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "5 5\n1 2\n2 5\n1 3\n3 4\n4 5\n", output: "2\n" },
    ],
  },
  "big-integer-add-basic": {
    statement: "给定两个非负大整数 a 和 b，请输出它们的和。数字可能远远超过 long long 的范围。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "输出 a + b 的结果，不要输出多余的前导零。",
    constraints: "1 <= len(a), len(b) <= 1000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "98765 8765\n", output: "107530\n" },
    ],
  },
  "big-integer-add-multiple": {
    statement: "给定 n 个非负大整数，请输出它们的总和。建议先封装两个大整数相加的函数，再在循环中反复调用。",
    inputFormat: "第一行一个整数 n。接下来 n 行，每行一个非负大整数。",
    outputFormat: "输出所有数字的总和，不要输出多余的前导零。",
    constraints: "1 <= n <= 100，单个数字长度不超过 500。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "3\n999\n1\n1\n", output: "1001\n" },
    ],
  },
  "big-integer-add-trace": {
    statement: "给定两个非负大整数 a 和 b，请用反向数组模拟高精度加法。第一行输出最终和；第二行按从低位到高位的顺序，输出每一轮计算得到的临时值 t。这里 t = carry + 当前位 a + 当前位 b，缺失的一位按 0 处理。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "第一行输出 a + b；第二行输出每一轮的 t，数字之间用一个空格分隔。",
    constraints: "1 <= len(a), len(b) <= 1000。第二行只输出主循环中的 t，不额外输出最后的 carry。",
    samples: [
      { input: "98765 8765\n", output: "107530\n10 13 15 17 10\n" },
    ],
  },
  "big-integer-compare": {
    statement: "给定两个非负大整数 a 和 b，请比较它们的大小。由于数字可能超过 long long，请用字符串长度和从高位到低位的字符比较来完成。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "如果 a > b 输出 >；如果 a < b 输出 <；如果相等输出 =。",
    constraints: "1 <= len(a), len(b) <= 1000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "12345 987654\n", output: "<\n" },
    ],
  },
  "big-integer-digit-frequency": {
    statement: "给定一个非负大整数，请统计数字 0 到 9 各出现了多少次。",
    inputFormat: "一行一个非负整数 s。",
    outputFormat: "输出 10 个整数，依次表示 0、1、2、...、9 的出现次数，数字之间用一个空格分隔。",
    constraints: "1 <= len(s) <= 10000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "1002003000\n", output: "7 1 1 1 0 0 0 0 0 0\n" },
    ],
  },
  "big-integer-digit-split": {
    statement: "给定一个非负大整数，请把它的每一位转换成数字，并按从高位到低位的顺序输出。",
    inputFormat: "一行一个非负整数 s。",
    outputFormat: "输出每一位数字，数字之间用一个空格分隔。",
    constraints: "1 <= len(s) <= 1000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "724105\n", output: "7 2 4 1 0 5\n" },
    ],
  },
  "big-integer-digit-sum": {
    statement: "给定一个非负大整数，请输出它所有数位上的数字之和。",
    inputFormat: "一行一个非负整数 s。",
    outputFormat: "输出各位数字和。",
    constraints: "1 <= len(s) <= 10000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "724105\n", output: "19\n" },
    ],
  },
  "big-integer-div-small-basic": {
    statement: "给定一个非负大整数 a 和一个正整数 b，请输出 a / b 的整数商。a 可能远远超过 long long 的范围，需要从高位到低位模拟长除法。",
    inputFormat: "一行包含一个非负大整数 a 和一个正整数 b。",
    outputFormat: "输出 a / b 的整数商，不要输出多余的前导零。",
    constraints: "1 <= len(a) <= 1000，1 <= b <= 10000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "98765 12\n", output: "8230\n" },
    ],
  },
  "big-integer-div-small-quot-rem": {
    statement: "给定一个非负大整数 a 和一个正整数 b，请用高精度除低精度的方法计算 a / b。第一行输出整数商，第二行输出余数。",
    inputFormat: "一行包含一个非负大整数 a 和一个正整数 b。",
    outputFormat: "第一行输出商；第二行输出余数。",
    constraints: "1 <= len(a) <= 1000，1 <= b <= 10000。余数必须满足 0 <= r < b。",
    samples: [
      { input: "98765 12\n", output: "8230\n5\n" },
    ],
  },
  "big-integer-div-small-trace": {
    statement: "给定一个非负大整数 a 和一个正整数 b，请模拟高精度除低精度。第一行输出整数商，第二行输出最终余数；第三行按从高位到低位的顺序，输出每次执行 r = r * 10 + digit 之后、写商之前的临时 r。",
    inputFormat: "一行包含一个非负大整数 a 和一个正整数 b。",
    outputFormat: "第一行输出商；第二行输出最终余数；第三行输出每次落下一位后的临时 r，数字之间用一个空格分隔。",
    constraints: "1 <= len(a) <= 500，1 <= b <= 10000。第三行长度应等于 a 的位数。",
    samples: [
      { input: "98765 12\n", output: "8230\n5\n9 98 27 36 5\n" },
    ],
  },
  "big-integer-factorial-small": {
    statement: "给定一个整数 n，请输出 n!。结果可能非常大，建议封装“高精度整数乘普通整数”的函数，并在循环中反复更新答案。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n! 的十进制表示。",
    constraints: "0 <= n <= 200。",
    samples: [
      { input: "10\n", output: "3628800\n" },
    ],
  },
  "big-integer-factorial-sum": {
    statement: "给定一个正整数 n，请输出 1! + 2! + ... + n!。建议维护当前阶乘 fact 和累计答案 sum：每一轮先更新 fact，再把 fact 加到 sum 中。",
    inputFormat: "一行一个正整数 n。",
    outputFormat: "输出 1! + 2! + ... + n! 的十进制表示。",
    constraints: "1 <= n <= 200。",
    samples: [
      { input: "10\n", output: "4037913\n" },
    ],
  },
  "big-integer-fibonacci": {
    statement: "给定一个非负整数 n，请输出 Fibonacci 数列的第 n 项。约定 F(0)=0，F(1)=1，F(n)=F(n-1)+F(n-2)。当 n 较大时，结果会超过 long long，需要用高精度加法完成递推。",
    inputFormat: "一行一个非负整数 n。",
    outputFormat: "输出 F(n) 的十进制表示。",
    constraints: "0 <= n <= 5000。",
    samples: [
      { input: "10\n", output: "55\n" },
    ],
  },
  "big-integer-low-position-query": {
    statement: "给定一个非负大整数 s 和 q 次询问。每次给出 k，请输出从低位开始数的第 k 位数字，k 从 0 开始。如果 k 超出数字长度，输出 0。",
    inputFormat: "第一行包含一个非负整数 s 和一个整数 q。第二行包含 q 个非负整数 k。",
    outputFormat: "输出 q 个数字，数字之间用一个空格分隔。",
    constraints: "1 <= len(s) <= 1000，1 <= q <= 100，0 <= k <= 2000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "98765 5\n0 1 4 5 10\n", output: "5 6 9 0 0\n" },
    ],
  },
  "big-integer-mul-big-basic": {
    statement: "给定两个非负大整数 a 和 b，请输出 a * b。两个数都可能远远超过 long long，需要使用反向数组模拟竖式乘法。",
    inputFormat: "一行两个非负大整数 a 和 b。",
    outputFormat: "输出 a * b 的结果，不要输出多余的前导零。",
    constraints: "1 <= len(a), len(b) <= 500。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "123 45\n", output: "5535\n" },
    ],
  },
  "big-integer-mul-big-grid-trace": {
    statement: "给定两个非负大整数 a 和 b，请用反向数组完成 a * b。第一行输出最终乘积；第二行输出统一进位之前的 raw 数组，也就是执行完所有 raw[i+j] += a[i] * b[j] 之后，从下标 0 到 len(a)+len(b)-1 的每一格数值。",
    inputFormat: "一行两个非负大整数 a 和 b。",
    outputFormat: "第一行输出 a * b；第二行输出进位前 raw 数组，数字之间用一个空格分隔。",
    constraints: "1 <= len(a), len(b) <= 200。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "123 45\n", output: "5535\n15 22 13 4 0\n" },
    ],
  },
  "big-integer-mul-small-basic": {
    statement: "给定一个非负大整数 a 和一个非负小整数 b，请输出 a * b。a 的长度可能远超 long long，需要用反向数组模拟竖式乘法。",
    inputFormat: "一行包含一个非负大整数 a 和一个非负整数 b。",
    outputFormat: "输出 a * b 的结果，不要输出多余的前导零。",
    constraints: "1 <= len(a) <= 1000；0 <= b <= 10000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "98765 12\n", output: "1185180\n" },
    ],
  },
  "big-integer-mul-small-trace": {
    statement: "给定一个非负大整数 a 和一个非负小整数 b，请用反向数组完成 a * b。第一行输出最终乘积；第二行按从低位到高位的顺序，输出主循环每一轮计算出的临时值 t。这里 t = a[i] * b + carry，第二行不额外输出最后拆分 carry 的过程。",
    inputFormat: "一行包含一个非负大整数 a 和一个非负整数 b。",
    outputFormat: "第一行输出 a * b；第二行输出每一轮主循环的 t，数字之间用一个空格分隔。",
    constraints: "1 <= len(a) <= 1000；0 <= b <= 10000。若 a 只有一位，也仍然输出一项 t。",
    samples: [
      { input: "98765 12\n", output: "1185180\n60 78 91 105 118\n" },
    ],
  },
  "big-integer-normalize-array": {
    statement: "给定一个高精度计算后的倒序结果数组 c，其中 c[0] 是个位，c[n-1] 是当前最高位。请删除最高位上多余的 0，但如果整个数就是 0，必须保留一个 0。",
    inputFormat: "第一行一个整数 n。第二行 n 个数字，按低位到高位的顺序给出。",
    outputFormat: "第一行输出规范化后的数组长度；第二行按低位到高位输出规范化后的数组。",
    constraints: "1 <= n <= 1000，0 <= c[i] <= 9。输入数组可能包含多个多余最高位 0。",
    samples: [
      { input: "5\n3 2 1 0 0\n", output: "3\n3 2 1\n" },
    ],
  },
  "big-integer-normalized-calculator": {
    statement: "请实现一个小型高精度计算器，每次操作都输出规范化后的结果。支持四种操作：add 表示 a + b；sub 表示 a - b，保证 a >= b；mul_small 表示 a 乘一个普通非负整数 b；div_small 表示 a 除以一个普通正整数 b，只输出整数商。输入数字本身也可能带有前导零。",
    inputFormat: "第一行一个整数 q。接下来 q 行，每行包含 op、a、b。op 为 add、sub、mul_small、div_small 之一。",
    outputFormat: "对每个操作输出一行规范化后的结果，不要输出多余前导零。",
    constraints: "1 <= q <= 30，1 <= len(a), len(b) <= 500。sub 保证 a >= b；mul_small 的 b 在 int 范围内；div_small 的 b 为正整数。",
    samples: [
      { input: "6\nadd 000999 0001\nsub 1000 0999\nsub 123456 123456\nmul_small 0000 12345\ndiv_small 0005 8\ndiv_small 1000 7\n", output: "1000\n1\n0\n0\n0\n142\n" },
    ],
  },
  "big-integer-overflow-count": {
    statement: "给定 n 个非负整数，请统计其中有多少个严格大于 9223372036854775807，因此不能用 long long 保存。",
    inputFormat: "第一行一个整数 n。接下来 n 行，每行一个非负整数。",
    outputFormat: "输出超出 long long 范围的数字个数。",
    constraints: "1 <= n <= 100，单个数字长度不超过 200。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "4\n1\n9223372036854775807\n9223372036854775808\n100000000000000000000\n", output: "2\n" },
    ],
  },
  "big-integer-power-small": {
    statement: "给定一个非负大整数 a 和一个非负整数 n，请输出 a^n。结果可能非常大，建议封装“高精度乘高精度”函数，并在循环中反复更新答案。约定 0^0 = 1。",
    inputFormat: "一行包含一个非负大整数 a 和一个非负整数 n。",
    outputFormat: "输出 a^n 的十进制表示。",
    constraints: "1 <= len(a) <= 80，0 <= n <= 100。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "12 3\n", output: "1728\n" },
    ],
  },
  "big-integer-raw-echo": {
    statement: "给定若干个非负大整数，请用字符串读入并按原样输出。数字可能远远超过 long long 的范围。",
    inputFormat: "第一行一个整数 n。接下来 n 行，每行一个非负大整数。",
    outputFormat: "按输入顺序输出这 n 个大整数，每个占一行。",
    constraints: "1 <= n <= 20，单个数字长度不超过 200。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "3\n0\n12345678901234567890\n100000000000000000000\n", output: "0\n12345678901234567890\n100000000000000000000\n" },
    ],
  },
  "big-integer-reverse-restore": {
    statement: "给定一个反向存储的大整数数组，其中第 0 个元素是个位。请把它还原成正常顺序的大整数输出。",
    inputFormat: "第一行一个整数 n。第二行 n 个数字，表示反向数组。",
    outputFormat: "输出正常顺序的大整数。",
    constraints: "1 <= n <= 1000。最高位可以为 0，但输出时不要删除数组内部代表数值的位。",
    samples: [
      { input: "5\n5 6 7 8 9\n", output: "98765\n" },
    ],
  },
  "big-integer-reverse-store": {
    statement: "给定一个非负大整数，请把它按反向数组存储，并输出数组内容。也就是先输出个位，再输出十位、百位。",
    inputFormat: "一行一个非负整数 s。",
    outputFormat: "输出反向数组中的数字，数字之间用一个空格分隔。",
    constraints: "1 <= len(s) <= 1000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "98765\n", output: "5 6 7 8 9\n" },
    ],
  },
  "big-integer-sub-basic": {
    statement: "给定两个非负大整数 a 和 b，且保证 a >= b，请输出 a - b 的结果。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "输出 a - b 的结果，不要输出多余的前导零。",
    constraints: "1 <= len(a), len(b) <= 1000。输入不含多余前导零，数字 0 例外，并保证 a >= b。",
    samples: [
      { input: "1000 999\n", output: "1\n" },
    ],
  },
  "big-integer-sub-borrow-count": {
    statement: "给定两个非负大整数 a 和 b，且保证 a >= b。请用反向数组模拟高精度减法。第一行输出最终差；第二行输出借位次数。这里每当某一位计算出的 t < 0，就记一次借位。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "第一行输出 a - b；第二行输出借位次数。",
    constraints: "1 <= len(a), len(b) <= 1000。输入不含多余前导零，数字 0 例外，并保证 a >= b。",
    samples: [
      { input: "1000 999\n", output: "1\n3\n" },
    ],
  },
  "big-integer-sub-ledger": {
    statement: "给定一个非负大整数余额 balance 和 n 笔扣款。请按顺序扣除每一笔金额，输出最终余额。题目保证任意时刻余额都不会小于当前扣款。",
    inputFormat: "第一行包含一个非负大整数 balance 和一个整数 n。接下来 n 行，每行一个非负大整数 cost。",
    outputFormat: "输出扣完所有金额后的最终余额，不要输出多余的前导零。",
    constraints: "1 <= n <= 100，balance 和每个 cost 的长度不超过 500。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "1000 3\n333\n333\n334\n", output: "0\n" },
    ],
  },
  "big-integer-sub-sign-batch": {
    statement: "给定 q 组非负大整数 a 和 b，请逐行输出每一组 a - b 的结果。这一题适合把 compare、subtractAbs 和 subtractSigned 都封装成函数。",
    inputFormat: "第一行一个整数 q。接下来 q 行，每行两个非负整数 a 和 b。",
    outputFormat: "输出 q 行，第 i 行为第 i 组 a - b 的带符号结果。",
    constraints: "1 <= q <= 100；每个数字长度不超过 500。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "3\n10 3\n3 10\n999 999\n", output: "7\n-7\n0\n" },
    ],
  },
  "big-integer-sub-signed": {
    statement: "给定两个非负大整数 a 和 b，请输出 a - b。结果可能为负数。建议先比较 a 和 b 的大小，必要时交换顺序并记录负号，再复用绝对值减法。",
    inputFormat: "一行两个非负整数 a 和 b。",
    outputFormat: "输出 a - b 的结果；负数需要带一个前导负号，0 不输出负号。",
    constraints: "1 <= len(a), len(b) <= 1000。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "12345 987654\n", output: "-975309\n" },
    ],
  },
  "big-integer-trim-string": {
    statement: "高精度除低精度时，商通常从左到右写入字符串，前面可能会出现多余的 0。给定一个只包含数字的字符串 q，请删除多余前导零；如果 q 表示 0，则输出一个 0。",
    inputFormat: "一行一个只包含数字的非空字符串 q。",
    outputFormat: "输出删除多余前导零后的字符串。",
    constraints: "1 <= len(q) <= 1000。q 可能全由 0 组成。",
    samples: [
      { input: "0008230\n", output: "8230\n" },
    ],
  },
  "big-integer-type-range": {
    statement: "给定一个非负整数 x，它可能超过 long long 的范围。请判断能保存它的最小类型：如果 x <= 2147483647，输出 int；否则如果 x <= 9223372036854775807，输出 long long；否则输出 big integer。",
    inputFormat: "一行一个非负整数 x。",
    outputFormat: "输出 int、long long 或 big integer。",
    constraints: "1 <= len(x) <= 100。输入不含多余前导零，数字 0 例外。",
    samples: [
      { input: "2147483648\n", output: "long long\n" },
    ],
  },
  "bubble-sort-basic": {
    statement: "给定 n 个整数，请使用排序算法将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "1 2 4 5 8\n" },
    ],
  },
  "bubble-sort-count": {
    statement: "给定 n 个整数，请按从小到大排序，并输出冒泡排序过程中发生的交换次数。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "第一行输出排序后的数组；第二行输出交换次数。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "1 2 4 5 8\n4\n" },
    ],
  },
  "bubble-sort-flag": {
    statement: "给定 n 个整数，请使用带 changed 标记的冒泡排序优化，并输出排序后的结果。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 2000，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n1 2 3 5 4\n", output: "1 2 3 4 5\n" },
    ],
  },
  "bubble-sort-inversions": {
    statement: "给定 n 个整数，每次只能交换相邻的两个数。请计算把数组从小到大排好至少需要多少次交换。这个次数等于数组中的逆序对数量：满足 i < j 且 a[i] > a[j] 的 (i, j) 的个数。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "一行一个整数，表示最少相邻交换次数。",
    constraints: "1 <= n <= 2000，整数范围在 [-10^9, 10^9] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "4\n" },
    ],
  },
  "bubble-sort-passes": {
    statement: "给定 n 个整数，使用带 changed 标记的优化冒泡排序从小到大排序：每一轮从左到右比较相邻元素，如果本轮发生过交换就继续下一轮，如果整轮都没有交换就提前停止。请输出外层循环实际执行的轮数。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "一行一个整数，表示优化冒泡排序实际执行的轮数。",
    constraints: "2 <= n <= 5000，整数范围在 [-10^9, 10^9] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "3\n" },
    ],
  },
  "bubble-sort-stable-index": {
    statement: "给定 n 个整数，可能含有重复值。请按从小到大的顺序稳定排序：值相等的元素必须保持它们在输入中的先后顺序。输出稳定排序后每个元素在原数组中的下标（从 1 开始）。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "一行 n 个整数，表示稳定排序后每个元素在原数组中的下标，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 1000，整数范围在 [-10^9, 10^9] 内。",
    samples: [
      { input: "5\n3 1 2 3 1\n", output: "2 5 3 1 4\n" },
    ],
  },
  "counting-sort-basic": {
    statement: "给定 n 个非负整数，请使用计数排序思想，将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个非负整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 1000，0 <= ai <= 1000。",
    samples: [
      { input: "6\n3 1 2 3 0 2\n", output: "0 1 2 2 3 3\n" },
    ],
  },
  "counting-sort-frequency": {
    statement: "给定 n 个范围在 0 到 m 之间的整数，请输出每个数值出现的次数。",
    inputFormat: "第一行两个整数 n 和 m。第二行包含 n 个整数，每个整数 x 满足 0 <= x <= m。",
    outputFormat: "输出 m + 1 个整数，第 i 个数表示数值 i 出现的次数。",
    constraints: "1 <= n <= 1000，0 <= m <= 1000。",
    samples: [
      { input: "6 3\n3 1 2 3 0 2\n", output: "1 1 2 2\n" },
    ],
  },
  "counting-sort-offset": {
    statement: "给定 n 个整数，数值可能为负数。请使用计数排序思想和 offset 映射，将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 1000，-1000 <= ai <= 1000。",
    samples: [
      { input: "7\n-2 3 0 -2 1 3 -1\n", output: "-2 -2 -1 0 1 3 3\n" },
    ],
  },
  "divide-binary-search-comparisons": {
    statement: "按闭区间二分模板查找 target。每次读取 a[mid] 记一次比较，找到或区间为空后输出比较次数。",
    inputFormat: "第一行 n 和 target；第二行 n 个严格递增整数。",
    outputFormat: "输出读取并比较中点元素的次数。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7 6\n1 2 3 4 5 6 7\n", output: "2\n" },
    ],
  },
  "divide-binary-search-index": {
    statement: "在严格递增数组中用二分查找 target，找到则输出 0-based 下标，否则输出 -1。",
    inputFormat: "第一行 n 和 target；第二行 n 个严格递增整数。",
    outputFormat: "输出目标下标或 -1。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7 11\n1 3 5 7 9 11 13\n", output: "5\n" },
    ],
  },
  "divide-cross-inversions": {
    statement: "给定两个各自非递减的数组 left 和 right，且 left 中元素在原数组的下标都更小。统计 left[i] > right[j] 的数对数量。",
    inputFormat: "第一行 n 和 m；第二、三行是两个非递减数组。",
    outputFormat: "输出跨区间逆序对数量。",
    constraints: "1 <= n,m <= 200000。",
    samples: [
      { input: "4 3\n1 4 6 9\n2 5 8\n", output: "6\n" },
    ],
  },
  "divide-fast-power-mod": {
    statement: "计算 base^exponent mod mod。指数可以很大，必须使用二进制快速幂。",
    inputFormat: "一行三个非负整数 base、exponent、mod。",
    outputFormat: "输出取模结果。",
    constraints: "0 <= base <= 10^18，0 <= exponent <= 10^18，1 <= mod <= 10^18。",
    samples: [
      { input: "2 10 1000\n", output: "24\n" },
    ],
  },
  "divide-fast-power-steps": {
    statement: "模拟快速幂处理指数的过程。输出 exponent 变为 0 需要的右移轮数，以及其中最低位为 1、会把 base 乘入答案的轮数。指数 0 输出 0 0。",
    inputFormat: "一行一个非负整数 exponent。",
    outputFormat: "输出 rounds multiplyRounds。",
    constraints: "0 <= exponent <= 10^18。",
    samples: [
      { input: "13\n", output: "4 3\n" },
    ],
  },
  "divide-full-tree-nodes": {
    statement: "一棵完整二叉递归树有 leaves 个叶子，leaves 保证是 2 的幂。输出整棵树的节点总数。",
    inputFormat: "一行一个 leaves。",
    outputFormat: "输出节点总数。",
    constraints: "1 <= leaves <= 2^50，且 leaves 是 2 的幂。",
    samples: [
      { input: "8\n", output: "15\n" },
    ],
  },
  "divide-inversion-count": {
    statement: "统计满足 i<j 且 a[i]>a[j] 的下标对数量。答案可能很大，请使用 long long。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "输出逆序对数量。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "5\n2 3 8 6 1\n", output: "5\n" },
    ],
  },
  "divide-level-work": {
    statement: "一个规模 n 的问题每轮把子问题规模向上折半，直到规模 1。根为第 0 层。输出拆分轮数 levels；若递归树每一层的总工作都记作 n，再输出包括叶子层在内的总工作 n*(levels+1)。",
    inputFormat: "一行一个正整数 n。",
    outputFormat: "输出 levels totalWork。",
    constraints: "1 <= n <= 10^12。",
    samples: [
      { input: "8\n", output: "3 32\n" },
    ],
  },
  "divide-lomuto-partition": {
    statement: "取最后一个元素为 pivot。从左向右扫描，把小于等于 pivot 的元素稳定地交换到边界左侧，最后让 pivot 就位。输出 pivot 的 0-based 下标与分区后的数组。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "第一行 pivot 下标；第二行分区后的数组。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "6\n7 2 5 1 8 5\n", output: "3\n2 5 1 5 8 7\n" },
    ],
  },
  "divide-lower-bound-index": {
    statement: "在非递减数组中找到第一个大于等于 target 的元素下标。若所有元素都小于 target，输出 n。",
    inputFormat: "第一行 n 和 target；第二行 n 个非递减整数。",
    outputFormat: "输出 0-based 下标，末尾插入位置为 n。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7 4\n1 2 4 4 4 8 10\n", output: "2\n" },
    ],
  },
  "divide-merge-sort": {
    statement: "使用归并排序将数组按非递减顺序排列。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "一行输出排序后的 n 个整数。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7\n5 2 9 1 5 6 3\n", output: "1 2 3 5 5 6 9\n" },
    ],
  },
  "divide-merge-two-sorted": {
    statement: "给定两个非递减数组，用双指针把它们合并成一个非递减数组。",
    inputFormat: "第一行 n 和 m；第二、三行分别为两个数组。",
    outputFormat: "输出合并后的 n+m 个整数。",
    constraints: "1 <= n,m <= 200000，n+m <= 300000。",
    samples: [
      { input: "4 5\n1 3 3 9\n2 3 5 8 10\n", output: "1 2 3 3 3 5 8 9 10\n" },
    ],
  },
  "divide-number-range": {
    statement: "在非递减数组中输出 target 第一次和最后一次出现的 0-based 下标；不存在时输出 -1 -1。",
    inputFormat: "第一行 n 和 target；第二行 n 个非递减整数。",
    outputFormat: "输出 first last。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "8 4\n1 2 4 4 4 4 7 9\n", output: "2 5\n" },
    ],
  },
  "divide-quick-sort": {
    statement: "使用快速排序将数组按非递减顺序排列。实现时要保证重复值情况下区间仍严格缩小。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "一行输出排序后的数组。",
    constraints: "1 <= n <= 200000。",
    samples: [
      { input: "7\n4 2 8 4 1 9 3\n", output: "1 2 3 4 4 8 9\n" },
    ],
  },
  "divide-range-maximum": {
    statement: "用分治递归求数组最大值。左右子问题返回后，用 max 合并当前区间答案。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "输出数组最大值。",
    constraints: "1 <= n <= 200000，元素绝对值不超过 10^18。",
    samples: [
      { input: "6\n-8 3 9 1 9 2\n", output: "9\n" },
    ],
  },
  "divide-range-sum": {
    statement: "用分治递归计算数组所有元素之和：长度为 1 时直接返回，其他区间拆成左右两半并合并答案。",
    inputFormat: "第一行 n；第二行 n 个整数。",
    outputFormat: "输出数组元素总和。",
    constraints: "1 <= n <= 200000，元素绝对值不超过 10^9。",
    samples: [
      { input: "5\n2 -1 4 3 7\n", output: "15\n" },
    ],
  },
  "dp-coin-min": {
    statement: "每种硬币可使用任意次，求凑成 amount 的最少硬币数；无法凑出输出 -1。",
    inputFormat: "第一行 n、amount；第二行 n 个币值。",
    outputFormat: "输出最少硬币数或 -1。",
    constraints: "n <= 30，amount <= 10000。",
    samples: [
      { input: "3 6\n1 3 4\n", output: "2\n" },
    ],
  },
  "dp-fibonacci-bottom-up": {
    statement: "按照 F(0)、F(1) 到 F(n) 的顺序填表，求 F(n)。",
    inputFormat: "一行 n。",
    outputFormat: "输出 F(n)。",
    constraints: "0 <= n <= 90。",
    samples: [
      { input: "20\n", output: "6765\n" },
    ],
  },
  "dp-fibonacci-memo": {
    statement: "定义 F(0)=0、F(1)=1、F(n)=F(n-1)+F(n-2)，使用记忆化递归求 F(n)。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n)。",
    constraints: "0 <= n <= 90。",
    samples: [
      { input: "10\n", output: "55\n" },
    ],
  },
  "dp-fibonacci-table": {
    statement: "定义 F(0)=F(1)=1、F(i)=F(i-1)+F(i-2)，输出 F(0..n)。",
    inputFormat: "一行 n。",
    outputFormat: "输出 n+1 个状态值。",
    constraints: "0 <= n <= 80。",
    samples: [
      { input: "6\n", output: "1 1 2 3 5 8 13\n" },
    ],
  },
  "dp-grid-paths": {
    statement: "从 n 行 m 列网格左上角出发，每次向下或向右，求到右下角的路径数。",
    inputFormat: "一行 n、m。",
    outputFormat: "输出路径数。",
    constraints: "1 <= n,m <= 20。",
    samples: [
      { input: "3 4\n", output: "10\n" },
    ],
  },
  "dp-grid-paths-obstacles": {
    statement: "网格中 '.' 可通行、'#' 是障碍。从左上角出发，每次向下或向右，求到右下角的路径数。",
    inputFormat: "第一行 n、m，随后 n 行网格。",
    outputFormat: "输出路径数。",
    constraints: "1 <= n,m <= 20。",
    samples: [
      { input: "3 4\n....\n.#..\n....\n", output: "4\n" },
    ],
  },
  "dp-house-robber": {
    statement: "选择若干个互不相邻的非负元素，使总和最大。",
    inputFormat: "第一行 n，第二行 n 个整数。",
    outputFormat: "输出最大和。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "6\n2 7 9 3 1 5\n", output: "16\n" },
    ],
  },
  "dp-knapsack-01": {
    statement: "每件物品最多选一次，在总重量不超过容量时求最大总价值。",
    inputFormat: "第一行 n、capacity；随后 n 行 weight、value。",
    outputFormat: "输出最大价值。",
    constraints: "1 <= n <= 100，capacity <= 10000。",
    samples: [
      { input: "4 7\n2 6\n3 10\n4 12\n5 13\n", output: "22\n" },
    ],
  },
  "dp-knapsack-01-rolling": {
    statement: "使用一维状态和倒序容量完成 01 背包。",
    inputFormat: "第一行 n、capacity；随后 n 行物品。",
    outputFormat: "输出最大价值。",
    constraints: "n <= 1000，capacity <= 10000。",
    samples: [
      { input: "4 7\n2 6\n3 10\n4 12\n5 13\n", output: "22\n" },
    ],
  },
  "dp-knapsack-count": {
    statement: "每个重量最多选一次，统计总重量恰好等于 capacity 的选择方案数。",
    inputFormat: "第一行 n、capacity；第二行 n 个重量。",
    outputFormat: "输出方案数。",
    constraints: "1 <= n <= 40，capacity <= 1000。",
    samples: [
      { input: "5 5\n1 2 3 4 5\n", output: "3\n" },
    ],
  },
  "dp-knapsack-exact": {
    statement: "每件物品最多选一次，求总重量恰好等于容量时的最大价值；无法装满输出 -1。",
    inputFormat: "第一行 n、capacity；随后 n 行 weight、value。",
    outputFormat: "输出最大价值或 -1。",
    constraints: "1 <= n <= 100，capacity <= 10000。",
    samples: [
      { input: "4 7\n2 6\n3 10\n4 12\n5 13\n", output: "22\n" },
    ],
  },
  "dp-lcs-length": {
    statement: "求两个字符串的最长公共子序列长度。",
    inputFormat: "两行不含空格的字符串。",
    outputFormat: "输出 LCS 长度。",
    constraints: "字符串长度不超过 1000。",
    samples: [
      { input: "ABCBDAB\nBDCABA\n", output: "4\n" },
    ],
  },
  "dp-lcs-table": {
    statement: "dp[i][j] 表示两个字符串长度 i、j 的前缀的 LCS 长度，输出 i=1..n、j=1..m 的表格。",
    inputFormat: "两行字符串。",
    outputFormat: "输出 n 行、每行 m 个整数。",
    constraints: "字符串长度不超过 30。",
    samples: [
      { input: "ABC\nAC\n", output: "1 1\n1 1\n1 2\n" },
    ],
  },
  "dp-lis-length": {
    statement: "求整数序列的最长严格上升子序列长度，子序列不要求连续。",
    inputFormat: "第一行 n，第二行 n 个整数。",
    outputFormat: "输出长度。",
    constraints: "1 <= n <= 3000。",
    samples: [
      { input: "8\n10 9 2 5 3 7 101 18\n", output: "4\n" },
    ],
  },
  "dp-lis-nondecreasing": {
    statement: "求最长不下降子序列长度，相邻选择的元素允许相等。",
    inputFormat: "第一行 n，第二行 n 个整数。",
    outputFormat: "输出长度。",
    constraints: "1 <= n <= 3000。",
    samples: [
      { input: "7\n3 1 2 2 5 4 4\n", output: "5\n" },
    ],
  },
  "dp-max-sum-no-adjacent-trace": {
    statement: "令 dp[i] 为前 i 个元素中选择互不相邻元素的最大和，输出 dp[1..n]。",
    inputFormat: "第一行 n，第二行 n 个非负整数。",
    outputFormat: "输出 n 个状态值。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "6\n2 7 9 3 1 5\n", output: "2 7 11 11 12 16\n" },
    ],
  },
  "dp-method-classifier": {
    statement: "输入 overlap、stateable、greedyProven 三个 0/1 特征。greedyProven 为 1 输出 GREEDY；否则前两项均为 1 输出 DP；其余输出 SEARCH。",
    inputFormat: "一行三个 0 或 1。",
    outputFormat: "输出 GREEDY、DP 或 SEARCH。",
    constraints: "输入只含 0 和 1。",
    samples: [
      { input: "1 1 0\n", output: "DP\n" },
    ],
  },
  "dp-min-cost-stairs": {
    statement: "有 n 级台阶，第 i 级代价为 cost[i]。可从地面踏上第 1 或第 2 级，之后每次向上 1 或 2 级，求到达第 n 级的最小总代价。",
    inputFormat: "第一行 n，第二行 n 个非负整数。",
    outputFormat: "输出最小总代价。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "5\n4 2 7 1 3\n", output: "6\n" },
    ],
  },
  "dp-number-triangle-max": {
    statement: "从数字三角形顶部出发，每步走左下或右下，求到底边的最大路径和。",
    inputFormat: "第一行 n，随后第 i 行 i 个整数。",
    outputFormat: "输出最大路径和。",
    constraints: "1 <= n <= 500。",
    samples: [
      { input: "4\n7\n3 8\n8 1 0\n2 7 4 4\n", output: "25\n" },
    ],
  },
  "dp-number-triangle-min": {
    statement: "从数字三角形顶部出发，每步走左下或右下，求到底边的最小路径和。",
    inputFormat: "第一行 n，随后第 i 行 i 个整数。",
    outputFormat: "输出最小路径和。",
    constraints: "1 <= n <= 500。",
    samples: [
      { input: "4\n7\n3 8\n8 1 0\n2 7 4 4\n", output: "15\n" },
    ],
  },
  "dp-palindrome-subsequence": {
    statement: "求字符串的最长回文子序列长度。",
    inputFormat: "一行字符串。",
    outputFormat: "输出长度。",
    constraints: "1 <= |s| <= 1000。",
    samples: [
      { input: "bbbab\n", output: "4\n" },
    ],
  },
  "dp-state-table-query": {
    statement: "按最小代价台阶规则，输出 dp[1] 到 dp[n]，dp[i] 表示到达第 i 级的最小总代价。",
    inputFormat: "第一行 n，第二行 n 个代价。",
    outputFormat: "输出 n 个状态值。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "5\n4 2 7 1 3\n", output: "4 2 9 3 6\n" },
    ],
  },
  "dp-stone-merge": {
    statement: "一排石子只能合并相邻两堆，每次代价为两堆石子总数，求合并成一堆的最小总代价。",
    inputFormat: "第一行 n，第二行 n 堆石子数。",
    outputFormat: "输出最小总代价。",
    constraints: "1 <= n <= 300。",
    samples: [
      { input: "4\n1 3 5 2\n", output: "22\n" },
    ],
  },
  "dp-transition-audit": {
    statement: "候选表应满足 dp[0]=dp[1]=1、dp[i]=dp[i-1]+dp[i-2]。输出首个错误下标；全部正确输出 OK。",
    inputFormat: "第一行 n，第二行 n+1 个候选状态。",
    outputFormat: "输出下标或 OK。",
    constraints: "1 <= n <= 80。",
    samples: [
      { input: "6\n1 1 2 3 6 8 13\n", output: "4\n" },
    ],
  },
  "greedy-activity-count": {
    statement: "给定 n 个半开活动区间 [start,end)。同一时刻只能参加一个活动，求最多能参加多少个。结束时刻等于下一个开始时刻不冲突。",
    inputFormat: "第一行 n；随后 n 行每行 start 和 end。",
    outputFormat: "输出最多活动数。",
    constraints: "1 <= n <= 200000，-10^9 <= start < end <= 10^9。",
    samples: [
      { input: "5\n1 3\n2 5\n4 6\n6 7\n5 8\n", output: "3\n" },
    ],
  },
  "greedy-activity-ids": {
    statement: "按结束时间从早到晚执行活动选择。结束时间相同时按输入编号小的在前。输出所选活动数量和依次选中的原编号。",
    inputFormat: "第一行 n；随后 n 行每行 start 和 end，编号从 1 开始。",
    outputFormat: "第一行输出数量；第二行输出所选编号，以空格分隔。",
    constraints: "1 <= n <= 100000，-10^9 <= start < end <= 10^9。",
    samples: [
      { input: "5\n1 3\n2 5\n4 6\n6 7\n5 8\n", output: "3\n1 3 4\n" },
    ],
  },
  "greedy-boats-count": {
    statement: "每条船最多坐两人且总重量不能超过 limit。给定每个人的体重，求运走所有人需要的最少船数。保证每个人都不超过限重。",
    inputFormat: "第一行 n 和 limit；第二行 n 个体重。",
    outputFormat: "输出最少船数。",
    constraints: "1 <= n <= 200000，1 <= weight_i <= limit <= 10^9。",
    samples: [
      { input: "4 5\n1 2 2 3\n", output: "2\n" },
    ],
  },
  "greedy-boats-pair-solo": {
    statement: "按最优轻重配对策略运走所有人。输出其中双人船数量和单人船数量。每条船最多两人。",
    inputFormat: "第一行 n 和 limit；第二行 n 个体重。",
    outputFormat: "输出双人船数量和单人船数量。",
    constraints: "1 <= n <= 200000，1 <= weight_i <= limit <= 10^9。",
    samples: [
      { input: "4 5\n1 2 2 3\n", output: "2 0\n" },
    ],
  },
  "greedy-coin-greedy-vs-optimal": {
    statement: "给定一组无限供应的正整数币值和目标金额。先按币值从大到小执行贪心找零，再用动态规划求真正的最少硬币数。无法凑出时对应结果输出 -1。",
    inputFormat: "第一行 n 和 amount；第二行 n 个互不相同的币值。",
    outputFormat: "依次输出贪心硬币数和最优硬币数，以空格分隔。",
    constraints: "1 <= n <= 20，1 <= amount <= 10000，1 <= coin <= amount。",
    samples: [
      { input: "3 6\n1 3 4\n", output: "3 2\n" },
    ],
  },
  "greedy-deadline-max-tasks": {
    statement: "所有任务从时刻 0 开始串行执行，任务有耗时 duration 和截止时刻 deadline。任务必须在自己的截止时刻前完成，求最多能完成多少个任务。",
    inputFormat: "第一行 n；随后 n 行 duration 和 deadline。",
    outputFormat: "输出最多任务数。",
    constraints: "1 <= n <= 200000，1 <= duration, deadline <= 10^9。",
    samples: [
      { input: "4\n3 4\n2 3\n1 2\n2 6\n", output: "3\n" },
    ],
  },
  "greedy-fractional-knapsack": {
    statement: "每件物品有重量和价值，可以拿走任意比例。背包容量有限，求能获得的最大价值。",
    inputFormat: "第一行 n 和容量；随后 n 行每行重量和价值，均为正整数。",
    outputFormat: "输出最大价值，保留两位小数。",
    constraints: "1 <= n <= 100000，容量、重量、价值均不超过 10^9。",
    samples: [
      { input: "3 50\n10 60\n20 100\n30 120\n", output: "240.00\n" },
    ],
  },
  "greedy-interval-cover-count": {
    statement: "从给定区间中选择尽量少的区间，连续覆盖目标线段 [L,R]。区间端点相接视为连续。无法覆盖输出 -1。",
    inputFormat: "第一行 n、L、R；随后 n 行每行一个区间的左右端点。",
    outputFormat: "输出最少区间数，或 -1。",
    constraints: "1 <= n <= 200000，-10^9 <= left < right <= 10^9，L < R。",
    samples: [
      { input: "4 0 10\n0 2\n1 5\n4 7\n6 10\n", output: "4\n" },
    ],
  },
  "greedy-interval-point-cover": {
    statement: "在数轴上选择尽量少的整数点，使每个闭区间 [left,right] 至少包含一个所选点。求最少点数。",
    inputFormat: "第一行 n；随后 n 行每行 left 和 right，端点均为整数。",
    outputFormat: "输出最少点数。",
    constraints: "1 <= n <= 200000，-10^9 <= left <= right <= 10^9。",
    samples: [
      { input: "3\n1 3\n2 5\n4 6\n", output: "2\n" },
    ],
  },
  "greedy-max-affordable-count": {
    statement: "每件物品最多购买一次。给定预算和每件物品的价格，求最多能购买多少件物品。",
    inputFormat: "第一行 n 和 budget；第二行 n 个正整数价格。",
    outputFormat: "输出最多购买件数。",
    constraints: "1 <= n <= 100000，0 <= budget <= 10^18，价格不超过 10^9。",
    samples: [
      { input: "5 6\n3 1 2 5 4\n", output: "3\n" },
    ],
  },
  "greedy-merge-interval-groups": {
    statement: "合并所有有交集或端点相接的闭区间，输出合并后剩余的连续区间段数。",
    inputFormat: "第一行 n；随后 n 行每行 left 和 right。",
    outputFormat: "输出合并后的区间段数。",
    constraints: "1 <= n <= 200000，-10^9 <= left <= right <= 10^9。",
    samples: [
      { input: "5\n1 3\n2 6\n8 10\n10 12\n20 21\n", output: "3\n" },
    ],
  },
  "greedy-min-dot-product": {
    statement: "可以任意重排两个长度为 n 的整数序列。求对应位置乘积之和的最小值。",
    inputFormat: "第一行 n；第二、三行分别是两个序列。",
    outputFormat: "输出最小点积。",
    constraints: "1 <= n <= 100000；元素绝对值不超过 10^6。",
    samples: [
      { input: "3\n1 3 -5\n-2 4 1\n", output: "-25\n" },
    ],
  },
  "greedy-min-refuels": {
    statement: "汽车从位置 0 出发驶向 target，初始油量 fuel，每单位油行驶一单位距离。路上每个加油站只能使用一次，可获得给定油量。求最少加油次数，无法到达输出 -1。",
    inputFormat: "第一行 n、target、fuel；随后 n 行 position 和 supply。",
    outputFormat: "输出最少加油次数，或 -1。",
    constraints: "0 <= n <= 200000，1 <= target <= 10^9，0 <= fuel <= 10^9；加油站位置在 (0,target) 内。",
    samples: [
      { input: "4 100 10\n10 60\n20 30\n30 30\n60 40\n", output: "2\n" },
    ],
  },
  "greedy-select-k-largest": {
    statement: "给定 n 个整数，请恰好选择其中 k 个数，使它们的和最大，输出这个最大和。",
    inputFormat: "第一行两个整数 n、k；第二行 n 个整数。",
    outputFormat: "输出能够得到的最大和。",
    constraints: "1 <= k <= n <= 100000；每个数绝对值不超过 10^9。",
    samples: [
      { input: "5 2\n1 9 3 7 2\n", output: "16\n" },
    ],
  },
  "greedy-select-k-values": {
    statement: "给定 n 个整数，输出其中最大的 k 个数，并按从大到小的顺序排列。重复值视为不同元素。",
    inputFormat: "第一行 n、k；第二行 n 个整数。",
    outputFormat: "一行输出 k 个整数，相邻数字以一个空格分隔。",
    constraints: "1 <= k <= n <= 100000；整数绝对值不超过 10^9。",
    samples: [
      { input: "6 3\n4 9 1 9 2 7\n", output: "9 9 7\n" },
    ],
  },
  "greedy-smallest-concatenation": {
    statement: "给定 n 个不含前导零的非负整数字符串，调整它们的顺序，使直接拼接得到的字符串字典序最小。结果保留输入数字本身的零。",
    inputFormat: "第一行 n；第二行 n 个数字字符串。",
    outputFormat: "输出最小拼接结果。",
    constraints: "1 <= n <= 10000；所有字符串总长度不超过 200000。",
    samples: [
      { input: "5\n3 30 34 5 9\n", output: "3033459\n" },
    ],
  },
  "greedy-standard-change": {
    statement: "使用面额 100、50、20、10、5、1 的无限硬币为给定金额找零，输出所需的最少硬币数。",
    inputFormat: "一行一个非负整数 amount。",
    outputFormat: "输出最少硬币数。",
    constraints: "0 <= amount <= 10^9。",
    samples: [
      { input: "186\n", output: "6\n" },
    ],
  },
  "greedy-water-order-average": {
    statement: "输出最小化等待时间的排队编号，以及平均等待时间。接水时间相同时编号小者在前，编号从 1 开始。",
    inputFormat: "第一行 n；第二行 n 个接水时间。",
    outputFormat: "第一行输出编号；第二行输出平均等待时间，保留两位小数。",
    constraints: "1 <= n <= 100000，1 <= t_i <= 10^9。",
    samples: [
      { input: "4\n3 1 4 2\n", output: "2 4 1 3\n2.50\n" },
    ],
  },
  "greedy-water-total-wait": {
    statement: "n 个人共用一个水龙头，第 i 个人接水需要 t_i 时间。调整排队顺序，使所有人的等待时间之和最小。第一个人的等待时间为 0。",
    inputFormat: "第一行 n；第二行 n 个接水时间。",
    outputFormat: "输出最小总等待时间。",
    constraints: "1 <= n <= 200000，1 <= t_i <= 10^9。",
    samples: [
      { input: "4\n3 1 4 2\n", output: "10\n" },
    ],
  },
  "insertion-sort-basic": {
    statement: "给定 n 个整数，请使用插入排序思想将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "1 2 4 5 8\n" },
    ],
  },
  "insertion-sort-desc": {
    statement: "给定 n 个整数，请使用插入排序思想将它们按从大到小的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出降序排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "8 5 4 2 1\n" },
    ],
  },
  "insertion-sort-shifts": {
    statement: "给定 n 个整数，请按从小到大插入排序，并输出排序过程中元素向右移动的次数。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "第一行输出排序后的数组；第二行输出右移次数。",
    constraints: "1 <= n <= 200。只有执行 a[j + 1] = a[j] 时才计入一次右移；相等元素不右移。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "1 2 4 5 8\n4\n" },
    ],
  },
  "merge-sort-basic": {
    statement: "给定 n 个整数，请使用归并排序思想，将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200000，整数范围在 [-1000000000, 1000000000] 内。",
    samples: [
      { input: "6\n6 3 5 1 4 2\n", output: "1 2 3 4 5 6\n" },
    ],
  },
  "merge-sort-inversions": {
    statement: "给定 n 个整数，请输出数组中的逆序对数量。若 i < j 且 a[i] > a[j]，则 (i, j) 是一个逆序对。可以在归并排序的合并过程中统计答案。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出一个整数，表示逆序对数量。",
    constraints: "1 <= n <= 200000，整数范围在 [-1000000000, 1000000000] 内，答案可能超过 int 范围。",
    samples: [
      { input: "5\n2 4 1 3 5\n", output: "3\n" },
    ],
  },
  "merge-two-sorted-arrays": {
    statement: "给定两个已经按非降序排列的数组，请用双指针将它们合并为一个新的非降序数组。",
    inputFormat: "第一行两个整数 n 和 m。第二行包含 n 个整数，第三行包含 m 个整数，两个数组均已按非降序排列。",
    outputFormat: "输出合并后的 n + m 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n, m <= 100000，整数范围在 [-1000000000, 1000000000] 内。",
    samples: [
      { input: "3 3\n3 5 6\n1 2 4\n", output: "1 2 3 4 5 6\n" },
    ],
  },
  "quick-select-kth": {
    statement: "给定 n 个整数和 k，请输出第 k 小的数。可以借用快速排序的分区思想，每次只递归进入包含第 k 小元素的一侧。",
    inputFormat: "第一行两个整数 n 和 k。第二行包含 n 个整数。",
    outputFormat: "输出第 k 小的整数。k 使用 1-based 排名。",
    constraints: "1 <= k <= n <= 2000，整数范围在 [-1000000000, 1000000000] 内。",
    samples: [
      { input: "7 4\n5 2 7 3 6 1 4\n", output: "4\n" },
    ],
  },
  "quick-sort-basic": {
    statement: "给定 n 个整数，请使用快速排序思想，将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 2000，整数范围在 [-1000000000, 1000000000] 内。",
    samples: [
      { input: "7\n5 2 7 3 6 1 4\n", output: "1 2 3 4 5 6 7\n" },
    ],
  },
  "quick-sort-partition": {
    statement: "给定 n 个整数，请以最后一个元素作为 pivot，对整个数组执行一次 Lomuto 分区。输出分区后的数组，以及 pivot 的最终下标。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "第一行输出分区后的数组；第二行输出 pivot 的最终下标，使用 0-based 下标。",
    constraints: "1 <= n <= 2000。分区时若 a[j] <= pivot，就交换进左侧小区间。",
    samples: [
      { input: "7\n5 2 7 3 6 1 4\n", output: "2 3 1 4 6 7 5\n3\n" },
    ],
  },
  "recurrence-boundary-climb-stairs": {
    statement: "一只小青蛙站在第 0 阶，每次可以向上跳 1 阶或 2 阶。给定目标台阶 n，请输出它到达第 n 阶的方法数。站在第 0 阶本身算 1 种起点方案，因此 n=0 时答案为 1。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出到达第 n 阶的方法数。",
    constraints: "0 <= n <= 90，答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "8\n" },
    ],
  },
  "recurrence-boundary-grid-sentinel": {
    statement: "在一个 n 行 m 列的方格中，从左上角出发，每次只能向右或向下走一格。请输出走到右下角的路径数。尝试设置 dp[0][1]=1，再让所有有效格统一从上方和左方累加，不单独编写首行、首列分支。",
    inputFormat: "一行两个整数 n 和 m。",
    outputFormat: "输出从左上角走到右下角的路径数。",
    constraints: "1 <= n,m <= 20，答案可以用 long long 存储。",
    samples: [
      { input: "3 4\n", output: "10\n" },
    ],
  },
  "recurrence-boundary-state-table": {
    statement: "定义数列 f[0]=2、f[1]=3，并且当 i>=2 时，f[i]=f[i-1]+f[i-2]。给定 n，请输出从 f[0] 到 f[n] 的完整状态表。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n+1 个整数 f[0]、f[1]、...、f[n]，数字之间用一个空格分隔。",
    constraints: "0 <= n <= 40，所有结果都可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "2 3 5 8 13 21\n" },
    ],
  },
  "recurrence-climb-stairs-basic": {
    statement: "有一条楼梯，你一次可以走 1 阶或 2 阶。请输出从第 0 阶走到第 n 阶的方法数。本题约定 f[0] = 1，表示什么都不走也是一种到达第 0 阶的方法。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出走到第 n 阶的方法数。",
    constraints: "0 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "8\n" },
    ],
  },
  "recurrence-climb-stairs-source-trace": {
    statement: "已知 f[0] = 1、f[1] = 1，且 f[i] = f[i - 1] + f[i - 2]。给定 n，请输出每个新状态的来源分解，格式为 i:a+b=c，表示 f[i] = f[i - 1] + f[i - 2]。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "从 i = 2 到 n，每行输出一条来源分解：i:a+b=c。",
    constraints: "2 <= n <= 20。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "2:1+1=2\n3:2+1=3\n4:3+2=5\n5:5+3=8\n" },
    ],
  },
  "recurrence-climb-stairs-transition": {
    statement: "有一条楼梯，你一次可以走 1 阶或 2 阶。请用最后一步分类的思想求出走到第 n 阶的方法数。本题约定 f[0] = 1，f[1] = 1，且 f[i] = f[i - 1] + f[i - 2]。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出走到第 n 阶的方法数。",
    constraints: "0 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "13\n" },
    ],
  },
  "recurrence-climb-stairs-transition-table": {
    statement: "仍然考虑一次走 1 阶或 2 阶的楼梯问题。已知 f[0] = 1、f[1] = 1，请输出从 f[2] 到 f[n] 这些通过递推新算出的状态值。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n - 1 个整数，依次为 f[2], f[3], ..., f[n]，数字之间用一个空格分隔。",
    constraints: "2 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "2 3 5 8 13\n" },
    ],
  },
  "recurrence-domino-tiling": {
    statement: "用若干块 2 x 1 的骨牌覆盖一个 2 x n 的矩形，骨牌可以竖着放，也可以横着放。请输出一共有多少种覆盖方法。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出覆盖 2 x n 矩形的方法数。",
    constraints: "0 <= n <= 45。空矩形 n = 0 时，覆盖方法数为 1。",
    samples: [
      { input: "5\n", output: "8\n" },
    ],
  },
  "recurrence-fibonacci-index-table": {
    statement: "给定 n，请同时输出 0-based Fibonacci 的 f[k] 和 1-based Fibonacci 的 F[k + 1]。其中 f[0] = 0，f[1] = 1；F[1] = 1，F[2] = 1。这张表用来观察同一类数列在不同题目定义下的下标偏移。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "从 k = 0 到 n，每行输出 k:f[k] F[k+1]，冒号后两个数字之间用一个空格分隔。",
    constraints: "0 <= n <= 20。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "0:0 1\n1:1 1\n2:1 2\n3:2 3\n4:3 5\n5:5 8\n" },
    ],
  },
  "recurrence-fibonacci-one-based": {
    statement: "给定一个正整数 n，请输出 Fibonacci 数列的第 n 项。本题约定 F(1) = 1，F(2) = 1，且对 i >= 3 有 F(i) = F(i - 1) + F(i - 2)。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n) 的值。",
    constraints: "1 <= n <= 90。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "8\n" },
    ],
  },
  "recurrence-fibonacci-zero-based": {
    statement: "给定一个非负整数 n，请输出 Fibonacci 数列的第 n 项。本题约定 F(0) = 0，F(1) = 1，且对 i >= 2 有 F(i) = F(i - 1) + F(i - 2)。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n) 的值。",
    constraints: "0 <= n <= 90。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "8\n" },
    ],
  },
  "recurrence-grid-paths-basic": {
    statement: "给定一个 n 行 m 列的方格地图。从左上角出发，每一步只能向右或向下走，请输出走到右下角一共有多少种不同走法。",
    inputFormat: "一行两个整数 n 和 m，表示网格有 n 行 m 列。",
    outputFormat: "输出从左上角走到右下角的方法数。",
    constraints: "1 <= n, m <= 30。答案可以用 long long 存储。",
    samples: [
      { input: "3 4\n", output: "10\n" },
    ],
  },
  "recurrence-grid-paths-obstacle": {
    statement: "给定一个 n 行 m 列的地图，'.' 表示可以走，'#' 表示障碍。从左上角出发，每一步只能向右或向下走，不能走进障碍格。请输出走到右下角的方法数。如果起点或终点是障碍，答案为 0。",
    inputFormat: "第一行两个整数 n 和 m。接下来 n 行，每行一个长度为 m 的字符串，只包含 '.' 和 '#'。",
    outputFormat: "输出从左上角走到右下角的方法数。",
    constraints: "1 <= n, m <= 30。答案可以用 long long 存储。",
    samples: [
      { input: "3 4\n....\n.#..\n....\n", output: "4\n" },
    ],
  },
  "recurrence-grid-paths-table": {
    statement: "给定 n 行 m 列的方格地图。请输出整张路径计数表，其中 dp[i][j] 表示从左上角走到第 i 行第 j 列的方法数。本题使用 1-based 行列含义，但输出时只输出数值表。",
    inputFormat: "一行两个整数 n 和 m。",
    outputFormat: "输出 n 行，每行 m 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n, m <= 12。答案可以用 long long 存储。",
    samples: [
      { input: "3 4\n", output: "1 1 1 1\n1 2 3 4\n1 3 6 10\n" },
    ],
  },
  "recurrence-known-to-unknown-sequence": {
    statement: "已知 f[1] = 1，f[2] = 2。对于 i >= 3，有 f[i] = f[i - 1] + f[i - 2]。给定 n，请输出 f[n]。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 f[n] 的值。",
    constraints: "1 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "13\n" },
    ],
  },
  "recurrence-new-state-log": {
    statement: "仍然已知 f[1] = 1，f[2] = 2，且 f[i] = f[i - 1] + f[i - 2]。给定 n，请只输出从 f[3] 到 f[n] 这些新算出的状态值。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n - 2 个整数，依次为 f[3], f[4], ..., f[n]，数字之间用一个空格分隔。",
    constraints: "3 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "3 5 8 13\n" },
    ],
  },
  "recurrence-number-tower-basic": {
    statement: "给定一个 n 层数塔。从最顶端出发，每一步只能走到下一层相邻的左下或右下位置。请输出从顶端走到底层能得到的最大路径和。",
    inputFormat: "第一行一个整数 n。接下来 n 行，第 i 行有 i 个整数，表示数塔第 i 层。",
    outputFormat: "输出最大路径和。",
    constraints: "1 <= n <= 50。每个数字在 0 到 1000000 之间，答案可以用 long long 存储。",
    samples: [
      { input: "5\n7\n3 8\n8 1 0\n2 7 4 4\n4 5 2 6 5\n", output: "30\n" },
    ],
  },
  "recurrence-number-tower-min": {
    statement: "给定一个 n 层数塔。从最顶端出发，每一步只能走到下一层相邻的左下或右下位置。请输出从顶端走到底层能得到的最小路径和。",
    inputFormat: "第一行一个整数 n。接下来 n 行，第 i 行有 i 个整数。",
    outputFormat: "输出最小路径和。",
    constraints: "1 <= n <= 50。每个数字在 0 到 1000000 之间，答案可以用 long long 存储。",
    samples: [
      { input: "5\n7\n3 8\n8 1 0\n2 7 4 4\n4 5 2 6 5\n", output: "17\n" },
    ],
  },
  "recurrence-number-tower-table": {
    statement: "给定一个 n 层数塔。请按自底向上的方法计算 f 表，其中 f[i][j] 表示从第 i 行第 j 个数走到底层的最大路径和。输出整张 f 表。",
    inputFormat: "第一行一个整数 n。接下来 n 行，第 i 行有 i 个整数。",
    outputFormat: "输出 n 行，第 i 行输出 i 个整数，表示 f[i][1] 到 f[i][i]，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 30。每个数字在 0 到 1000000 之间，答案可以用 long long 存储。",
    samples: [
      { input: "5\n7\n3 8\n8 1 0\n2 7 4 4\n4 5 2 6 5\n", output: "30\n23 21\n20 13 10\n7 12 10 10\n4 5 2 6 5\n" },
    ],
  },
  "recurrence-pascal-triangle-query": {
    statement: "给定 n 和 k，请输出杨辉三角第 n 行第 k 个数。本题使用 1-based 行列号，并保证 1 <= k <= n。",
    inputFormat: "一行两个整数 n 和 k。",
    outputFormat: "输出第 n 行第 k 个数。",
    constraints: "1 <= k <= n <= 60。答案可以用 long long 存储。",
    samples: [
      { input: "5 3\n", output: "6\n" },
    ],
  },
  "recurrence-pascal-triangle-row": {
    statement: "给定一个正整数 n，请输出杨辉三角的第 n 行。本题使用 1-based 行号：第 1 行是 1，第 2 行是 1 1。建议用 f[i][j] 表示第 i 行第 j 个数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出第 n 行的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 60。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "1 4 6 4 1\n" },
    ],
  },
  "recurrence-pascal-triangle-table": {
    statement: "给定一个正整数 n，请输出杨辉三角的前 n 行。每一行两端都是 1，内部格满足 f[i][j] = f[i - 1][j - 1] + f[i - 1][j]。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n 行，第 i 行包含 i 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 20。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "1\n1 1\n1 2 1\n1 3 3 1\n1 4 6 4 1\n" },
    ],
  },
  "recurrence-rolling-climb-stairs": {
    statement: "有一条楼梯，你一次可以走 1 阶或 2 阶。本题约定 f[0] = 1，f[1] = 1，且 f[i] = f[i - 1] + f[i - 2]。请用滚动变量求走到第 n 阶的方法数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出走到第 n 阶的方法数。",
    constraints: "0 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "13\n" },
    ],
  },
  "recurrence-rolling-fibonacci": {
    statement: "给定一个非负整数 n，请输出 0-based Fibonacci 的第 n 项。本题约定 F(0) = 0，F(1) = 1，且 F(i) = F(i - 1) + F(i - 2)。请尝试只使用少量变量完成递推，而不是保存整张数组表。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n) 的值。",
    constraints: "0 <= n <= 90。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "8\n" },
    ],
  },
  "recurrence-rolling-trace": {
    statement: "从 0-based Fibonacci 开始：F(0) = 0，F(1) = 1。请用变量 a、b 表示当前窗口里的两个旧状态，从 i = 2 到 n 输出每一步的计算过程，格式为 i:a+b=c。输出之后再执行 a = b、b = c。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "从 i = 2 到 n，每行输出一条滚动过程：i:a+b=c。",
    constraints: "2 <= n <= 20。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "2:0+1=1\n3:1+1=2\n4:1+2=3\n5:2+3=5\n6:3+5=8\n" },
    ],
  },
  "recurrence-state-table": {
    statement: "仍然考虑一次走 1 阶或 2 阶的楼梯问题。请输出 f[0] 到 f[n] 的整张状态表，其中 f[i] 表示走到第 i 阶的方法数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n + 1 个整数，依次为 f[0], f[1], ..., f[n]，数字之间用一个空格分隔。",
    constraints: "0 <= n <= 45。答案可以用 long long 存储。",
    samples: [
      { input: "5\n", output: "1 1 2 3 5 8\n" },
    ],
  },
  "recurrence-third-order-sequence": {
    statement: "已知 f[1] = 1，f[2] = 1，f[3] = 2。对于 i >= 4，有 f[i] = f[i - 1] + f[i - 2] + f[i - 3]。给定 n，请输出 f[n]。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 f[n] 的值。",
    constraints: "1 <= n <= 35。答案可以用 long long 存储。",
    samples: [
      { input: "6\n", output: "13\n" },
    ],
  },
  "recursion-array-max": {
    statement: "用递归求从当前下标到数组末尾的最大值，再与当前元素比较。",
    inputFormat: "第一行 n，第二行 n 个整数。",
    outputFormat: "输出数组最大值。",
    constraints: "1 <= n <= 10000，每个数绝对值不超过 10^9。",
    samples: [
      { input: "5\n3 8 2 9 4\n", output: "9\n" },
    ],
  },
  "recursion-binary-search-trace": {
    statement: "在递增数组中递归二分查找 target。每层先输出当前 mid；结束后输出 result=下标，未找到为 -1。",
    inputFormat: "第一行 n 和 target，第二行 n 个严格递增整数。",
    outputFormat: "先逐行输出访问的 mid，最后输出 result=index。",
    constraints: "1 <= n <= 100000。",
    samples: [
      { input: "7 6\n1 2 3 4 5 6 7\n", output: "3\n5\nresult=5\n" },
    ],
  },
  "recursion-combination": {
    statement: "使用 C(n,k)=C(n-1,k-1)+C(n-1,k)，当 k=0 或 k=n 时返回 1。",
    inputFormat: "一行两个整数 n 和 k。",
    outputFormat: "输出组合数 C(n,k)。",
    constraints: "0 <= k <= n <= 25。",
    samples: [
      { input: "5 2\n", output: "10\n" },
    ],
  },
  "recursion-countdown": {
    statement: "给定正整数 n，请只使用递归按从 n 到 1 的顺序输出所有整数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "一行输出 n 到 1，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 1000。",
    samples: [
      { input: "4\n", output: "4 3 2 1\n" },
    ],
  },
  "recursion-depth-trace": {
    statement: "调用 trace(n,0)。进入一层输出 depth 个短横线和 enter n；子调用结束后输出同样缩进的 leave n。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "按调用栈顺序输出进入与返回轨迹。",
    constraints: "1 <= n <= 100。",
    samples: [
      { input: "2\n", output: "enter 2\n-enter 1\n-leave 1\nleave 2\n" },
    ],
  },
  "recursion-digit-sum": {
    statement: "给定非负整数 n，用 n%10 取当前个位、n/10 缩小问题，递归求各位数字之和。",
    inputFormat: "一行一个非负整数 n。",
    outputFormat: "输出 n 的各位数字之和。",
    constraints: "0 <= n <= 10^18。",
    samples: [
      { input: "12034\n", output: "10\n" },
    ],
  },
  "recursion-enter-leave": {
    statement: "调用 visit(n) 时先输出 enter n，递归 visit(n-1)，再输出 leave n；n=1 时不再递归。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每个事件占一行，严格按调用栈执行顺序输出。",
    constraints: "1 <= n <= 1000。",
    samples: [
      { input: "3\n", output: "enter 3\nenter 2\nenter 1\nleave 1\nleave 2\nleave 3\n" },
    ],
  },
  "recursion-euclid-trace": {
    statement: "递归求 gcd(a,b)。每层先按 depth:a,b 输出参数，b=0 后返回，最后输出 gcd=答案。",
    inputFormat: "一行两个正整数 a 和 b。",
    outputFormat: "输出每层参数轨迹和最终答案。",
    constraints: "1 <= a,b <= 10^18。",
    samples: [
      { input: "48 18\n", output: "0:48,18\n1:18,12\n2:12,6\n3:6,0\ngcd=6\n" },
    ],
  },
  "recursion-factorial-basic": {
    statement: "使用 factorial(n)=n*factorial(n-1) 计算 n!，约定 0!=1。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n!。",
    constraints: "0 <= n <= 20。",
    samples: [
      { input: "5\n", output: "120\n" },
    ],
  },
  "recursion-factorial-trace": {
    statement: "递归计算 n!，并在每层子调用返回后按 k!=value 输出 k 从 1 到 n 的回收结果。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n 行，第 k 行格式为 k!=k! 的值。",
    constraints: "1 <= n <= 20。",
    samples: [
      { input: "5\n", output: "1!=1\n2!=2\n3!=6\n4!=24\n5!=120\n" },
    ],
  },
  "recursion-fibonacci-basic": {
    statement: "定义 F(0)=0、F(1)=1，使用 F(n)=F(n-1)+F(n-2) 递归求第 n 项。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n)。",
    constraints: "0 <= n <= 30。",
    samples: [
      { input: "6\n", output: "8\n" },
    ],
  },
  "recursion-fibonacci-calls": {
    statement: "运行朴素递归 Fibonacci，并统计函数被调用的总次数，出口调用也要计数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "第一行输出 F(n)，第二行输出总调用次数。",
    constraints: "0 <= n <= 30。",
    samples: [
      { input: "5\n", output: "5\n15\n" },
    ],
  },
  "recursion-fibonacci-memo": {
    statement: "用递归计算 Fibonacci；每个 F(k) 第一次算出后保存，后续调用直接返回缓存结果。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 F(n)。",
    constraints: "0 <= n <= 90。",
    samples: [
      { input: "50\n", output: "12586269025\n" },
    ],
  },
  "recursion-gcd": {
    statement: "使用 gcd(a,b)=gcd(b,a%b)，并在 b=0 时返回 a。",
    inputFormat: "一行两个正整数 a 和 b。",
    outputFormat: "输出 a 和 b 的最大公约数。",
    constraints: "1 <= a,b <= 10^18。",
    samples: [
      { input: "48 18\n", output: "6\n" },
    ],
  },
  "recursion-hanoi-count": {
    statement: "用 T(0)=0、T(n)=2*T(n-1)+1 递归计算移动 n 个盘子的最少次数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出最少移动次数。",
    constraints: "0 <= n <= 60。",
    samples: [
      { input: "3\n", output: "7\n" },
    ],
  },
  "recursion-hanoi-disk-counts": {
    statement: "执行汉诺塔递归。盘子编号从 1 到 n，1 为最小盘；统计完整过程中每个盘子被移动几次。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "一行输出盘子 1 到 n 的移动次数。",
    constraints: "1 <= n <= 20。",
    samples: [
      { input: "3\n", output: "4 2 1\n" },
    ],
  },
  "recursion-hanoi-moves": {
    statement: "把 n 个盘子从 A 柱经 B 柱移动到 C 柱，输出标准递归算法产生的每一步。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每行输出 from->to，表示一次移动。",
    constraints: "1 <= n <= 10。",
    samples: [
      { input: "2\n", output: "A->B\nA->C\nB->C\n" },
    ],
  },
  "recursion-palindrome": {
    statement: "比较当前区间两端字符；相同则递归检查 left+1 到 right-1，区间长度不超过 1 时成功。",
    inputFormat: "一行一个不含空格的字符串 s。",
    outputFormat: "是回文串输出 YES，否则输出 NO。",
    constraints: "1 <= len(s) <= 2000。",
    samples: [
      { input: "racecar\n", output: "YES\n" },
    ],
  },
  "recursion-power-two": {
    statement: "约定 2^0=1，使用 power(n)=2*power(n-1) 递归计算 2^n。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 2^n。",
    constraints: "0 <= n <= 60。",
    samples: [
      { input: "5\n", output: "32\n" },
    ],
  },
  "recursion-print-range": {
    statement: "给定 left 和 right，用 current+1 让参数靠近出口，输出闭区间内全部整数。",
    inputFormat: "一行两个整数 left 和 right，保证 left<=right。",
    outputFormat: "一行输出 left 到 right。",
    constraints: "-1000 <= left <= right <= 1000。",
    samples: [
      { input: "3 7\n", output: "3 4 5 6 7\n" },
    ],
  },
  "recursion-print-up": {
    statement: "先递归到出口，再在回收阶段按从 1 到 n 的顺序输出整数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "一行输出 1 到 n，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 1000。",
    samples: [
      { input: "4\n", output: "1 2 3 4\n" },
    ],
  },
  "recursion-reverse-string": {
    statement: "让下标从 0 递归走到字符串末尾，并在回收阶段输出字符，得到反转结果。",
    inputFormat: "一行一个不含空格的字符串 s。",
    outputFormat: "输出 s 反转后的字符串。",
    constraints: "1 <= len(s) <= 1000。",
    samples: [
      { input: "hello\n", output: "olleh\n" },
    ],
  },
  "recursion-sum-stack": {
    statement: "递归求 1 到 n 的和；每一层要先取得子调用返回值，再与当前 n 相加。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 1 到 n 的和。",
    constraints: "1 <= n <= 10000。",
    samples: [
      { input: "4\n", output: "10\n" },
    ],
  },
  "recursion-sum-to-n": {
    statement: "定义 sum(n)=n+sum(n-1)，用递归求 1 到 n 的整数和。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 1+2+...+n 的值。",
    constraints: "1 <= n <= 10000，答案可用 long long 存储。",
    samples: [
      { input: "5\n", output: "15\n" },
    ],
  },
  "recursion-tree-inorder": {
    statement: "二叉树用 1-based 完全二叉树数组表示，值 0 表示空节点。按左、根、右输出所有非空节点。",
    inputFormat: "第一行数组长度 n，第二行 n 个整数。",
    outputFormat: "一行输出中序遍历。",
    constraints: "1 <= n <= 1023，根节点非空。",
    samples: [
      { input: "7\n1 2 3 4 5 6 7\n", output: "4 2 5 1 6 3 7\n" },
    ],
  },
  "recursion-tree-postorder": {
    statement: "二叉树用 1-based 完全二叉树数组表示，值 0 表示空节点。按左、右、根输出所有非空节点。",
    inputFormat: "第一行数组长度 n，第二行 n 个整数。",
    outputFormat: "一行输出后序遍历。",
    constraints: "1 <= n <= 1023，根节点非空。",
    samples: [
      { input: "7\n1 2 3 4 5 6 7\n", output: "4 5 2 6 7 3 1\n" },
    ],
  },
  "recursion-tree-preorder": {
    statement: "二叉树用 1-based 完全二叉树数组表示，值 0 表示空节点。按根、左、右输出所有非空节点。",
    inputFormat: "第一行数组长度 n，第二行 n 个整数。",
    outputFormat: "一行输出前序遍历，数字之间用空格分隔。",
    constraints: "1 <= n <= 1023，根节点非空。",
    samples: [
      { input: "7\n1 2 3 4 5 6 7\n", output: "1 2 4 5 3 6 7\n" },
    ],
  },
  "search-balanced-parentheses": {
    statement: "给定括号对数 n，请按字典序输出所有由 n 对小括号组成的合法序列。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每行一个合法括号序列。",
    constraints: "1 <= n <= 9。",
    samples: [
      { input: "3\n", output: "((()))\n(()())\n(())()\n()(())\n()()()\n" },
    ],
  },
  "search-binary-strings": {
    statement: "给定长度 n，请按字典序输出所有长度为 n 的二进制串。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每行一个二进制串，按字典序从小到大输出。",
    constraints: "1 <= n <= 10。",
    samples: [
      { input: "3\n", output: "000\n001\n010\n011\n100\n101\n110\n111\n" },
    ],
  },
  "search-budget-check": {
    statement: "搜索每层最多 b 个分支，深度为 d，叶子上界是 b^d。判断这个上界是否不超过 limit，计算时不能溢出。",
    inputFormat: "一行三个非负整数 b、d 和 limit。",
    outputFormat: "b^d <= limit 输出 YES，否则输出 NO。",
    constraints: "1 <= b,limit <= 10^18，0 <= d <= 10^18。",
    samples: [
      { input: "3 10 59048\n", output: "NO\n" },
    ],
  },
  "search-combination-sum-k": {
    statement: "从 1,2,...,n 中选出 k 个不同的数，统计和恰好等于 target 的组合数。",
    inputFormat: "一行三个整数 n、k 和 target。",
    outputFormat: "输出符合条件的组合数。",
    constraints: "1 <= k <= n <= 25，1 <= target <= 1000。",
    samples: [
      { input: "5 2 5\n", output: "2\n" },
    ],
  },
  "search-combinations-basic": {
    statement: "从 1,2,...,n 中选出 k 个不同的数。请按字典序输出所有组合，每个组合内部递增。",
    inputFormat: "一行两个整数 n 和 k。",
    outputFormat: "每行一个组合。",
    constraints: "1 <= k <= n <= 15。",
    samples: [
      { input: "4 2\n", output: "1 2\n1 3\n1 4\n2 3\n2 4\n3 4\n" },
    ],
  },
  "search-dfs-leaf-count": {
    statement: "长度为 n 的序列每个位置有 m 种选择。用 DFS 枚举决策过程，只在递归出口累加叶子数。",
    inputFormat: "一行两个整数 n 和 m。",
    outputFormat: "输出 DFS 搜索树的叶子数。",
    constraints: "0 <= n <= 12，1 <= m <= 8。",
    samples: [
      { input: "3 2\n", output: "8\n" },
    ],
  },
  "search-dfs-sequences": {
    statement: "长度为 n 的序列每个位置都可以填 1 到 m。请按字典序输出所有序列。",
    inputFormat: "一行两个整数 n 和 m。",
    outputFormat: "每行一个序列，数字之间用一个空格分隔。",
    constraints: "1 <= n,m <= 6，m^n <= 50000。",
    samples: [
      { input: "2 2\n", output: "1 1\n1 2\n2 1\n2 2\n" },
    ],
  },
  "search-fixed-weight-binary": {
    statement: "给定 n 和 k，请按字典序输出所有长度为 n、恰好包含 k 个 1 的二进制串。",
    inputFormat: "一行两个整数 n 和 k。",
    outputFormat: "每行一个符合条件的二进制串。",
    constraints: "1 <= n <= 15，0 <= k <= n。",
    samples: [
      { input: "4 2\n", output: "0011\n0101\n0110\n1001\n1010\n1100\n" },
    ],
  },
  "search-full-tree-node-count": {
    statement: "完整搜索树每个非叶子都有 b 个子节点，根深度为 0，叶子深度为 d。输出所有层的节点总数。",
    inputFormat: "一行两个整数 b 和 d。",
    outputFormat: "输出 1+b+b^2+...+b^d。",
    constraints: "1 <= b <= 20，0 <= d <= 15，答案不超过 long long。",
    samples: [
      { input: "2 3\n", output: "15\n" },
    ],
  },
  "search-knapsack-backtrack": {
    statement: "有 n 件物品，每件有重量和价值，每件最多选一次。用回溯在总重量不超过 capacity 时最大化总价值。",
    inputFormat: "第一行 n 和 capacity；接下来 n 行是重量和价值。",
    outputFormat: "输出最大总价值。",
    constraints: "1 <= n <= 30。",
    samples: [
      { input: "4 7\n2 6\n3 10\n4 12\n5 13\n", output: "22\n" },
    ],
  },
  "search-maze-path-count": {
    statement: "统计从左上角到右下角的简单路径数。每次可向上下左右移动，同一条路径中不能重复走同一格。",
    inputFormat: "第一行 n 和 m；接下来 n 行是迷宫。",
    outputFormat: "输出简单路径数。",
    constraints: "1 <= n,m <= 7，可通过格子不超过 24 个。",
    samples: [
      { input: "2 2\n..\n..\n", output: "2\n" },
    ],
  },
  "search-maze-reachable": {
    statement: "给定迷宫，'.' 表示可通过，'#' 表示墙。每次可向上下左右移动一格，判断能否从左上角到达右下角。",
    inputFormat: "第一行 n 和 m；接下来 n 行是迷宫。",
    outputFormat: "可达输出 YES，否则输出 NO。",
    constraints: "1 <= n,m <= 50。",
    samples: [
      { input: "3 3\n...\n.#.\n...\n", output: "YES\n" },
    ],
  },
  "search-n-queens-count": {
    statement: "在 n*n 棋盘上放置 n 个皇后，使任意两个皇后都不在同一行、同一列或同一条对角线上。输出合法方案数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出合法方案数。",
    constraints: "1 <= n <= 12。",
    samples: [
      { input: "4\n", output: "2\n" },
    ],
  },
  "search-n-queens-first": {
    statement: "按行从上到下放置皇后，每行按列从左到右尝试。输出 DFS 找到的第一个合法方案。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "有解输出 n 个 1-based 列号，无解输出 NONE。",
    constraints: "1 <= n <= 12。",
    samples: [
      { input: "4\n", output: "2 4 1 3\n" },
    ],
  },
  "search-permutation-basic": {
    statement: "给定 n，请按字典序输出 1,2,...,n 的所有全排列。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每行一个排列，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 8。",
    samples: [
      { input: "3\n", output: "1 2 3\n1 3 2\n2 1 3\n2 3 1\n3 1 2\n3 2 1\n" },
    ],
  },
  "search-permutation-kth": {
    statement: "按字典序枚举 1,2,...,n 的全排列，请输出第 k 个排列，k 从 1 开始。",
    inputFormat: "一行两个整数 n 和 k。",
    outputFormat: "输出第 k 个排列。",
    constraints: "1 <= n <= 9，1 <= k <= n!。",
    samples: [
      { input: "3 4\n", output: "2 3 1\n" },
    ],
  },
  "search-pruned-subset-sum": {
    statement: "给定 n 个正整数，统计和为 target 的子集数。使用“当前和已超标”与“所有剩余数全选也不足”两类剪枝。",
    inputFormat: "第一行 n 和 target；第二行 n 个正整数。",
    outputFormat: "输出和为 target 的子集数。",
    constraints: "1 <= n <= 35，0 <= target <= 100000。",
    samples: [
      { input: "5 7\n1 2 3 4 5\n", output: "3\n" },
    ],
  },
  "search-subset-sum-count": {
    statement: "给定 n 个正整数，每个数可选或不选。统计元素和恰好等于 target 的子集数，不同下标视为不同选择。",
    inputFormat: "第一行 n 和 target；第二行 n 个正整数。",
    outputFormat: "输出方案数，target=0 时空集也计一个方案。",
    constraints: "1 <= n <= 25，0 <= target <= 1000。",
    samples: [
      { input: "4 5\n1 2 3 4\n", output: "2\n" },
    ],
  },
  "search-subsets-basic": {
    statement: "对 1,2,...,n 的每个元素，按“不选”后“选”的顺序 DFS，输出所有叶子对应的子集。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "每行一个子集，空集输出 {}。",
    constraints: "1 <= n <= 15。",
    samples: [
      { input: "2\n", output: "{}\n2\n1\n1 2\n" },
    ],
  },
  "search-tree-level-count": {
    statement: "二进制串搜索树从深度 0 的根开始，每个非叶子都有 0、1 两个子节点。用 DFS 统计深度 0 到 n 每层的节点数。",
    inputFormat: "一行一个整数 n。",
    outputFormat: "输出 n+1 个整数，表示各层节点数。",
    constraints: "0 <= n <= 20。",
    samples: [
      { input: "4\n", output: "1 2 4 8 16\n" },
    ],
  },
  "selection-sort-basic": {
    statement: "给定 n 个整数，请使用选择排序思想将它们按从小到大的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n6 3 5 1 4\n", output: "1 3 4 5 6\n" },
    ],
  },
  "selection-sort-desc": {
    statement: "给定 n 个整数，请使用选择排序思想将它们按从大到小的顺序输出。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "输出降序排序后的 n 个整数，数字之间用一个空格分隔。",
    constraints: "1 <= n <= 200，整数范围在 [-10000, 10000] 内。",
    samples: [
      { input: "5\n6 3 5 1 4\n", output: "6 5 4 3 1\n" },
    ],
  },
  "selection-sort-trace": {
    statement: "给定 n 个整数，请按从小到大选择排序。第一行输出排序结果；第二行输出每一轮扫描结束后最终选中的 minIndex。若 n=1，第二行输出空行。",
    inputFormat: "第一行一个整数 n。第二行包含 n 个整数。",
    outputFormat: "第一行输出排序后的数组；第二行输出每一轮选择的 minIndex。",
    constraints: "1 <= n <= 200。选择最小值时只在 a[j] < a[minIndex] 时更新，遇到相等元素不更新。",
    samples: [
      { input: "5\n5 1 4 2 8\n", output: "1 2 4 5 8\n1 3 2 3\n" },
    ],
  },
};
