/**
 * 发给 opencode 的生成 prompt 模板。
 *
 * 关键设计：prompt 里要求 agent 每阶段开始/结束输出固定格式的阶段标记
 * （〔stepkey〕 / 〔stepkey✓〕），前端据此把 opencode 事件流映射到五步卡契约。
 * 产物硬约束：只写到 frontend/src/agent-output/，不注册 specRegistry、不改课时页，
 * 避免 agent 改动已交付内容。
 */

export type AgentMode = "elicit" | "solve";

export type ProblemStatement = {
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  samples: Array<{ input: string; output: string }>;
};

export type GenerateTarget = {
  mode: AgentMode;
  /** elicit 模式：课时标题。 */
  lessonTitle: string;
  /** elicit 模式：课时需求描述。 */
  description: string;
  /** solve 模式：题目名（例题或导入题目的标题）。 */
  problemTitle?: string;
  /** solve 模式：完整题面（导入的 Markdown 或题库抽取）。 */
  problem?: ProblemStatement;
  /** 本次生成专属的隔离输出目录（相对项目根，如 frontend/src/agent-output/<hex>）。 */
  outputDir?: string;
};

export const ELICIT_STEPS = ["elicit", "design-doc", "spec-match", "produce", "verify"] as const;
export const SOLVE_STEPS = ["analyze", "solve", "design", "produce", "verify"] as const;

export function stepsForMode(mode: AgentMode): readonly string[] {
  return mode === "elicit" ? ELICIT_STEPS : SOLVE_STEPS;
}

const MODE_STEP_HINTS: Record<AgentMode, readonly string[]> = {
  elicit: [
    "elicit：追问教研——教学目标、受众、孩子如何操作（可自问自答给出推荐）。",
    "design-doc：整理交互设计文档要点（步骤引擎、操作与反馈、儿童友好核对）。",
    "spec-match：按 references/renderer-selection.md 选 1 个渲染器，定合法 kind 与状态形状。",
    "produce：产出 frontend/src/agent-output/<新文件名>.ts（纯函数 createXxxSpec），并把文件内容原样打印在消息里。",
    "verify：跑 npx tsx scripts/check_specs.ts 自证 error 清零；不过则回 produce 修复。",
  ],
  solve: [
    "analyze：分析题目——要什么、整体思路（2~5 句孩子能听懂的话）、关键状态。",
    "solve：写 C++ 标准解（可写到临时文件自检，但**不要提交到判题后端、不要跑任何命令行判题**——本地 bash 提交命令会挂起，卡住整个生成）。",
    "design：把思路映射为交互设计，按 references/renderer-selection.md 选渲染器、定 kind。",
    "produce：产出 frontend/src/agent-output/<新文件名>.ts（纯函数 createXxxSpec），并把文件内容原样打印在消息里。",
    "verify：跑 npx tsx scripts/check_specs.ts 自证 error 清零；不过则回 produce 修复。",
  ],
};

/** 把完整题面渲染成 prompt 里的题目段落。 */
function renderProblemSection(problem: ProblemStatement): string {
  const lines = [
    `## 题目`,
    problem.statement || "（无题目描述）",
  ];
  if (problem.inputFormat) lines.push(`\n**输入格式**：${problem.inputFormat}`);
  if (problem.outputFormat) lines.push(`**输出格式**：${problem.outputFormat}`);
  if (problem.constraints) lines.push(`**数据范围**：${problem.constraints}`);
  if (problem.samples && problem.samples.length > 0) {
    lines.push(`**样例**：`);
    problem.samples.forEach((sample, index) => {
      lines.push(`样例 ${index + 1} 输入：`);
      lines.push("```\n" + sample.input.trimEnd() + "\n```");
      lines.push(`样例 ${index + 1} 输出：`);
      lines.push("```\n" + sample.output.trimEnd() + "\n```");
    });
  }
  return lines.join("\n");
}

export function buildAgentPrompt(target: GenerateTarget): string {
  const steps = stepsForMode(target.mode);
  const sequence = steps.map((s) => `〔${s}〕`).join(" → ");
  const hints = MODE_STEP_HINTS[target.mode].map((line) => `- ${line}`).join("\n");

  const isSolve = target.mode === "solve";
  const titleLine = isSolve ? `题目：${target.problemTitle ?? target.lessonTitle}` : `课时/题目：${target.lessonTitle}`;
  const targetSection = isSolve && target.problem
    ? renderProblemSection(target.problem)
    : `需求：${target.description}`;

  return [
    `你是"算法互动实验"生产 Agent，任务：为下面这个课时/题目生产一份"前端互动实验" spec 数据文件。`,
    ``,
    `## 目标`,
    titleLine,
    targetSection,
    ``,
    `## 方法`,
    `严格按项目 Skill 流程执行：参考 .claude/skills/algorithm-interactive-builder/SKILL.md 与`,
    `references/renderer-selection.md（7 渲染器决策表）；用 glob/grep 快速定位关键信息，`,
    `不要逐个完整读取大文件；参照 frontend/src/*Spec.ts 的既有写法（CODE 常量 + 状态克隆 helper + createXxxSpec）。`,
    ``,
    `## 阶段标记契约（必须遵守）`,
    `前端会按你输出的阶段标记**实时显示当前步骤**：运行到哪一步，页面就显示哪一步，`,
    `其余步骤不出现。因此必须严格遵守：`,
    `1. **按顺序一个阶段一个阶段来**：先单独输出本阶段开始标记 〔stepkey〕 + 1~3 句面向学生/教研/评审的摘要（做了什么、结论是什么，不要展示内部思考细节）→ 执行本阶段工作 → 输出 〔stepkey✓〕 + 结论 → 才进入下一阶段。`,
    `2. **不要跳步、不要提前打印后续阶段的标记**。每一步的 〔stepkey〕 只在该步真正开始时输出，〔stepkey✓〕 只在该步完成后输出；一次只出现一个阶段的标记。`,
    `3. 阶段序列（依次）：${sequence}`,
    `4. **速度**：不要为找"标准答案"反复读大文件——用 glob/grep 快速定位，参考 SKILL.md 与 references/renderer-selection.md 足够；elicit/analyze 用自问自答 3~5 句给出推荐即可。`,
    `${hints}`,
    ``,
    `## 硬约束`,
    `1. 产物**只写**到本次请求专属目录 ${target.outputDir ?? "frontend/src/agent-output/"}（相对项目根），文件名如 insertion-sort.ts。`,
    `2. **严禁**修改项目内任何其他文件（现有 spec、模板、课时页、agent-output/ 下其他目录），也**不要读**其他请求生成的内容；需要参考时只读基础封装（SKILL.md、references/、frontend/src/*Spec.ts 现有写法）。`,
    `3. 产物文件的 import 路径按实际位置写：interactionSpec.ts 在 frontend/src/ 下，从产物所在目录向上走到 frontend/src/ 的层数决定 ../ 数量（如 agent-output/<用户>/<hex>/ 下需 ../../../）；不要照抄平铺目录里的 ../interactionSpec。`,
    `3. spec 的每步 state 必须是不可变快照；message 中文、动作化、≤20 字；codeLine 指向你打印的代码行。`,
    `4. 必须至少一步含 expectedAction（可交互），首步 kind=ready、末步 kind=complete。`,
    `5. verify 后用一个自然段总结：产出了哪个文件、选了哪个渲染器、用了哪些 kind、校验 error 数。`,
    ``,
    `现在开始，按阶段标记契约输出。`,
  ].join("\n");
}
