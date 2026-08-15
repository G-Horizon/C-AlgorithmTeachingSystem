/**
 * 发给 opencode 的生成 prompt 模板。
 *
 * 关键设计：prompt 里要求 agent 每阶段开始/结束输出固定格式的阶段标记
 * （〔stepkey〕 / 〔stepkey✓〕），前端据此把 opencode 事件流映射到五步卡契约。
 * 产物硬约束：只写到 frontend/src/agent-output/，不注册 specRegistry、不改课时页，
 * 避免 agent 改动已交付内容。
 */

export type AgentMode = "elicit" | "solve" | "video";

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
/** 视频生产（algorithm-manim-builder 六步）：追问 → 设计文档 → 骨架匹配 → 场景生产 → 渲染 → 自验。 */
export const VIDEO_STEPS = ["elicit", "design-doc", "skeleton-match", "produce", "render", "verify"] as const;

export function stepsForMode(mode: AgentMode): readonly string[] {
  if (mode === "elicit") return ELICIT_STEPS;
  if (mode === "solve") return SOLVE_STEPS;
  return VIDEO_STEPS;
}

const MODE_STEP_HINTS: Record<AgentMode, readonly string[]> = {
  elicit: [
    "elicit：追问教研——教学目标、受众、孩子如何操作（可自问自答给出推荐）。",
    "design-doc：整理交互设计文档要点（步骤引擎、操作与反馈、儿童友好核对）。",
    "spec-match：按 references/renderer-selection.md 选 1 个渲染器，定合法 kind 与状态形状。",
    "produce：产出 frontend/src/agent-output/<新文件名>.ts（纯函数 createXxxSpec），并把文件内容原样打印在消息里。",
    "verify：跑 npx tsx scripts/check_specs.ts 自证 error 清零（该脚本已覆盖 agent-output/ 下全部产物，含本次新文件）；再跑 python scripts/verify_spec_interactive.py <产物路径> 自证浏览器能交互到 complete（进入后第一步就能操作，不能有\"柱体能看不能动\"的死步骤）；两道都过才算完成，不过则回 produce 修复。",
  ],
  solve: [
    "analyze：分析题目——要什么、整体思路（2~5 句孩子能听懂的话）、关键状态。",
    "solve：写 C++ 标准解（可写到临时文件自检，但**不要提交到判题后端、不要跑任何命令行判题**——本地 bash 提交命令会挂起，卡住整个生成）。",
    "design：把思路映射为交互设计，按 references/renderer-selection.md 选渲染器、定 kind。",
    "produce：产出 frontend/src/agent-output/<新文件名>.ts（纯函数 createXxxSpec），并把文件内容原样打印在消息里。",
    "verify：跑 npx tsx scripts/check_specs.ts 自证 error 清零（该脚本已覆盖 agent-output/ 下全部产物，含本次新文件）；再跑 python scripts/verify_spec_interactive.py <产物路径> 自证浏览器能交互到 complete（进入后第一步就能操作，不能有\"柱体能看不能动\"的死步骤）；两道都过才算完成，不过则回 produce 修复。",
  ],
  video: [
    "elicit：**先单独输出 〔elicit〕 开始标记**，再按 .claude/skills/algorithm-manim-builder/refs/追问问题集.md 的 7 层问题自问自答 3~5 句给出推荐（教学目标→受众→关键状态→镜头分镜→节奏→视觉/代码映射→验收，每层结论写成可读人话），最后输出 〔elicit✓〕——不展示的是内部推理链，追问结论本身就是产出，必须展示。",
    "design-doc：按 .claude/skills/algorithm-manim-builder/templates/视频设计文档模板.md 整理 <hex>/视频设计.md（六段：教学定位 / 镜头分镜 / 呈现层设计 / 代码映射 / 节奏 / 验收）；节奏段必须含渲染成本预估（成片秒数 = Σ 各 wait 秒，渲染秒数 ≈ 成片秒数 × 3~8），预估 >8 分钟先降级（冲突检测段快放、wait 减到 0.1~0.2s、成片 ≤3 分钟），不硬渲。",
    "skeleton-match：读设计文档的「呈现层设计」段，用 manim/common/skeleton.py 的 select_skeleton() 选骨架（A 数组/B 表格/C 树递归/D 网格），记录要用的公共件清单。",
    "produce：产出 <hex>/<topic>_scene.py，类名 <Topic>Visualization（含 Visualization 后缀 + construct 方法），一个镜头一个方法，顶层导入公共件（from scene_shell import ...），学生可见代码为完整 C++（3~10 行）。",
    "render：opencode bash 工具约 15 分钟超时，**绝不让 bash 长阻塞**——用 Start-Process 后台启动 manim 渲染到 <hex>/media/（秒级返回），每 ~30s Test-Path 查 <hex>/media/videos/<topic>_scene/480p15/<Class>.mp4 直到出现（最多 ~25 分钟）；失败读 <hex>/render.err.log -Tail 40 诊断重跑；会话中断重连后先查 mp4、已有成片直接进 verify 不重渲。",
    "verify：跑 check_scene_skeleton.py + check_text_collisions.py（sparse 模式，不跑 full）+ ffmpeg 抽 3~5 帧到 <hex>/frames/ + 写 <hex>/自验清单.md，无 P0/P1 后输出交接说明（**不运行 reviewer 做完整审片**，交接由人在产物页完成）。",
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
    `5. **expectedAction.type 必须对照 references/renderer-selection.md 的"用户动作契约"表**：sequence 只能用 swap/keep/select（**没有 drag**，拖拽统一用 swap 且 target=要拖的那张卡，且只能放在 kind="compare" 的步骤上）；graph/table/recursion/grid/numberArray/interval 只能用 select（interval 只能放在 kind="decide" 上，跳过用 target="skip-<id>"）。措辞与动作一致：select 说"点/选/访问"，swap 说"拖"，keep 说"停/不动"。用错动作类型或放错 kind 会让学生无论怎么操作都判定失败，交互卡死。`,
    `6. **createXxxSpec 的参数必须带默认值**（如 values: readonly number[] = [...]），预览页用无参 create() 调用。`,
    `7. verify 后用一个自然段总结：产出了哪个文件、选了哪个渲染器、用了哪些 kind、校验 error 数。`,
    `8. **CODE 常量保持精简**：参考 bubbleSortSpec.ts 的短代码风格，只保留讲算法必需的核心片段，去掉不影响理解的样板（可省 #include/using/main 包壳），每行尽量 ≤34 字符，避免代码面板 340px 宽度下折行导致高亮行错位。`,
    `9. **codeLine 必须与实际行号一致**：所有行号按 1 起算；最终确定 CODE 后，逐行重数一遍每个 codeLine 常量指向的确实是打印代码里对应语义的行（如"判断"步指向 if 条件行、"选中"步指向执行行），改过一行代码就重新核对，防止整体偏一行。`,
    `10. **最后输出话题标题**：verify 完成后，单独输出一行 〔title〕...〔/title〕，用 ≤10 字中文短名概括这个互动实验（如"冒泡排序的交换次数"）。只输出标题本身，不要标点、不要"标题："前缀、不要解释。前端会把它作为历史话题名。`,
    ``,
    `现在开始，按阶段标记契约输出。`,
  ].join("\n");
}

/** 场景文件顶部引导脚本：向上探测项目根，把 manim/common 加入 sys.path。
 *  agent 生成的场景写在 agent-output/<hex>/ 深层目录，公共件在项目根 manim/common/，
 *  用 while 向上探测（而不是写死 parents[N]），cwd 无关、深度变化都不坏。
 *  注意项目 manim/ 目录不是 Python 包（无 __init__.py），from manim import * 命中 pip 的 manim 库。 */
const VIDEO_SYS_PATH_BOOTSTRAP = `from pathlib import Path
import sys

from manim import *  # noqa: E402

_here = Path(__file__).resolve()
_root = _here
while not (_root / "manim" / "common").is_dir() and _root != _root.parent:
    _root = _root.parent
_common = _root / "manim" / "common"
if str(_common) not in sys.path:
    sys.path.insert(0, str(_common))`;

/**
 * 视频生产（algorithm-manim-builder 六步）prompt：elicit → design-doc →
 * skeleton-match → produce → render → verify 生产一支 Manim 教学视频。
 * 与互动 spec 的 buildAgentPrompt 并列；渲染在 render 步由 agent 自跑
 * （-ql 480p15 渲染到专属 <hex>/media/，--media_dir 隔离，不污染正式 media/videos/）。
 */
export function buildVideoPrompt(target: GenerateTarget): string {
  const sequence = VIDEO_STEPS.map((s) => `〔${s}〕`).join(" → ");
  const hints = MODE_STEP_HINTS.video.map((line) => `- ${line}`).join("\n");
  const dir = target.outputDir ?? "frontend/src/agent-output/";

  return [
    `你是"算法教学视频"生产 Agent，任务：为下面这个课时制作一支 Manim 教学视频（480p15 审片版）。`,
    ``,
    `## 目标`,
    `课时/题目：${target.lessonTitle}`,
    `需求（Markdown，可能模糊，由你在 elicit 步自问自答细化）：`,
    `---需求开始---`,
    target.description || "（无）",
    `---需求结束---`,
    ``,
    `## 方法`,
    `严格按 backend/opencode-skills/algorithm-manim-builder/SKILL.md（opencode 专用副本：渲染用后台进程+轮询，防 bash 超时）六步流程执行；用 glob/grep 快速定位关键信息，`,
    `不要逐个读取大文件；参照 manim/scenes/sorting/*_scene.py 的既有写法（sys.path 引导 + 顶层公共件 import + 镜头方法结构）。`,
    ``,
    `## 阶段标记契约（必须遵守）`,
    `前端会按你输出的阶段标记**实时显示当前步骤**：运行到哪一步，页面就显示哪一步，其余步骤不出现。因此必须严格遵守：`,
    `1. **按顺序一个阶段一个阶段来**：先单独输出本阶段开始标记 〔stepkey〕 + 1~3 句面向学生/教研/评审的摘要（做了什么、结论是什么，不要展示内部思考细节）→ 执行本阶段工作 → 输出 〔stepkey✓〕 + 结论 → 才进入下一阶段。`,
    `2. **不要跳步、不要提前打印后续阶段的标记**。每一步的 〔stepkey〕 只在该步真正开始时输出，〔stepkey✓〕 只在该步完成后输出；一次只出现一个阶段的标记。`,
    `3. 阶段序列（依次）：${sequence}`,
    `4. **速度**：不要为找"标准答案"反复读大文件——用 glob/grep 快速定位，参考 SKILL.md 与 manim/scenes/sorting/*_scene.py 足够；elicit 用自问自答 3~5 句给出推荐即可。`,
    `${hints}`,
    ``,
    `## 硬约束`,
    `1. 产物**只写**到本次请求专属目录 ${dir}（相对项目根）：<topic>_scene.py、视频设计.md、media/（渲染输出）、frames/（抽帧）、自验清单.md。`,
    `2. **严禁**修改项目内任何其他文件（manim/scenes/、docs/、media/、scripts/、frontend/src/ 现有内容），也**不要读**其他请求生成的内容；需要参考时只读公共件（manim/common/、manim/scenes/skeletons/、backend/opencode-skills/algorithm-manim-builder/SKILL.md、.claude/skills/algorithm-manim-builder/refs/）。`,
    `3. 场景文件顶部必须带下面的 sys.path 引导样板，然后**顶层导入**公共件（from scene_shell import ... / from theme import ... / from array_widgets import ...）。**禁止 \`from manim.common...\`（会命中 manim 库的 common 子包）。** 样板（把 ... 换成真实符号）：`,
    ``,
    VIDEO_SYS_PATH_BOOTSTRAP,
    ``,
    `4. 场景类名必须含 Visualization（如 HeapSortVisualization）并含 construct 方法；一个镜头一个方法（show_intro / show_model / show_process / show_code_mapping 等）；学生可见代码为完整 C++（3~10 行，花括号/分号/int/swap 齐全，绝无 Python 语法）。`,
    `5. 渲染 480p15 到 ${dir}/media/（opencode bash 工具约 15 分钟超时，**绝不让 bash 命令长时间阻塞**，必须用**后台进程 + 轮询**）：`,
    ``,
    `   1) 先按设计文档的渲染预估确认 ≤8 分钟（成片秒数 × 3~8；>8 分钟先快放冲突检测段降级，不硬渲）；`,
    `   2) 后台启动渲染（cwd 项目根；命令单行、无管道/重定向/引号嵌套、无 &&/分号，参数用逗号数组、正斜杠路径、窗口隐藏）：`,
    `      Start-Process python -ArgumentList '-m','manim','-ql','${dir}/<topic>_scene.py','<Topic>Visualization','--media_dir','${dir}/media','--progress_bar','none','-v','error' -RedirectStandardError '${dir}/render.err.log' -WindowStyle Hidden`,
    `   3) 每 ~30s 轮询一次成片，最多 ~25 分钟：Test-Path ${dir}/media/videos/<topic>_scene/480p15/<Topic>Visualization.mp4 → True 即完成；`,
    `   4) 进程已退出但无成片 → Get-Content ${dir}/render.err.log -Tail 40 诊断，修复后重跑 2) 的同一条命令（幂等安全）；`,
    `   5) 会话中断重连后**先 Test-Path 查 mp4**：已有成片直接进 verify、不要重渲。`,
    `6. verify 自验（按顺序，全部通过才算完成；不过则回 produce 修复）：`,
    `   1) python .claude/skills/algorithm-manim-builder/scripts/check_scene_skeleton.py ${dir}/<topic>_scene.py → 必须输出 SCENE SKELETON CHECK: PASS；`,
    `   2) python .claude/skills/algorithm-video-quality-reviewer/scripts/check_text_collisions.py ${dir}/<topic>_scene.py <Topic>Visualization → 必须输出"未发现文字碰撞箱重叠"（sparse 模式即可，不要跑 --mode full，耗时）；`,
    `   3) 用 ffmpeg 抽 3~5 帧到 ${dir}/frames/（命令同样保持单行无管道）；`,
    `   4) 把自验结果写 ${dir}/自验清单.md，无 P0/P1；`,
    `   5) **不运行 algorithm-video-quality-reviewer 做完整审片**（会无限审片导致超时）——交接 reviewer 由人在产物页完成，verify 只输出交接说明。`,
    `7. verify 后用一段自然段总结：产出了哪个场景文件、设计文档、mp4 路径、碰撞检测结果。`,
    `8. **最后输出话题标题**：verify 完成后，单独输出一行 〔title〕...〔/title〕，用 ≤10 字中文短名概括这支视频（如"冒泡排序的过程动画"）。只输出标题本身，不要标点、不要"标题："前缀、不要解释。前端会把它作为历史话题名。`,
    ``,
    `现在开始，按阶段标记契约输出。`,
  ].join("\n");
}

/** 一次追问轮次（问题 + 老师回答 + 理解复述），供"开始生成"轮整合。 */
export type BrainstormQa = {
  question: string;
  answer: string;
  /** 该轮 Agent 给出的可点击选项（〔option〕…〔/option〕 提取），老师可点按钮代替打字。 */
  options?: string[];
};

/**
 * 追问选项协议（前端按钮化）：
 * Agent 想让老师做选择时，用 〔option〕… 包裹每个具体选项，放在问题末尾
 * （可嵌在 〔question〕…〔/question〕 内）。例：
 *   〔question〕想让孩子怎么操作交换？〔option〕点选两数后自动交换〔option〕拖拽两数交换〔/question〕
 * 选项段没有强制收尾标记：一个选项的文本持续到 〔/option〕、〔/question〕、下一个 〔option〕 或文末为止，
 * 因此完全配对写 〔option〕…〔/option〕 或省略收尾标记都成立。前端把每个选项渲染成可点击按钮，
 * 老师点一下即发送该文本；也可无视按钮手动输入。
 */

/** 提取文本里所有 〔option〕… 选项（去除空白、跳过空项）。 */
export function extractBrainstormOptions(text: string): string[] {
  const options: string[] = [];
  // 剥掉配对收尾标记，统一成"〔option〕文本 直到 question 结束/下一个 option/文末"
  const normalized = text.replace(/〔\/option〕/g, "");
  const re = /〔option〕([\s\S]*?)(?=〔\/question〕|〔option〕|$)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(normalized)) !== null) {
    const option = match[1].trim();
    if (option) options.push(option);
  }
  return options;
}

/** 剥掉 question/option 标记（含整个 option 段），留下可展示的问题文本。 */
export function stripBrainstormMarkers(text: string): string {
  return text
    .replace(/〔option〕[\s\S]*?(?=〔\/option〕|〔\/question〕|〔option〕|$)/g, "")
    .replace(/〔\/?question〕/g, "")
    .replace(/〔option〕|〔\/option〕/g, "")
    .trim();
}

/**
 * 追问初始轮 prompt：让 Agent 面向教研老师逐轮追问教学需求。
 *
 * 关键协议：**一次只问一个问题**，用 〔question〕…〔/question〕 包裹；问完就停，
 * 等老师回答（每轮由 /generate 面板发送，复用同一 opencode session）。老师回复
 * 「开始生成」后结束追问，进入五步生成。参考 refs/追问问题集.md 的分层盘问。
 */
export function buildBrainstormInitPrompt(requirement: string, outputDir: string): string {
  return [
    `你是"算法互动实验"的**教研追问 Agent**：面向 4-6 年级学生的算法课，老师给出一个可能很模糊的需求，需要你把做互动实验必需的细节逐项问清楚。`,
    ``,
    `老师的需求（Markdown，可能模糊、可能缺很多信息）：`,
    `---需求开始---`,
    requirement || "（老师还没写内容，你可以先请老师描述想做什么）",
    `---需求结束---`,
    ``,
    `## 追问规则（必须严格遵守）`,
    `1. **一次只问一个问题**，不要一次问多个，不要自问自答，不要猜测答案替老师决定。`,
    `2. 问题用 〔question〕...〔/question〕 包裹；前面可加 1~2 句背景说明（为什么要问这个、对互动有什么影响），但整个回答只问一个主题。`,
    `3. 参考 .claude/skills/algorithm-interactive-builder/refs/追问问题集.md 的分层顺序：教学目标 → 受众 → 知识点拆解 → 操作设计 → 反馈与儿童友好 → 边界与验收，一层问完再进下一层。`,
    `4. 想让老师做选择时，把每个具体选项用 〔option〕...〔/option〕 包裹，放在问题末尾（可嵌在 〔question〕...〔/question〕 内）。例如：〔question〕想让孩子怎么操作交换？〔option〕点选两数后自动交换〔option〕拖拽两数交换〔/question〕。前端会把每个选项渲染成可点击的按钮，老师点一下即发送该文本，不用复制粘贴；老师也可以无视按钮，在输入框手动输入。`,
    `5. 选项文本 ≤20 字、具体、可独立作答（不要带编号或"选项 A"字样）；一次最多 4 个；没有真正的选择时就**不要**输出任何 〔option〕 标记。`,
    `6. 问完就停，不要继续输出、不要进入生成。老师会逐轮回答，之后你会收到"老师的回答：…"。`,
    `7. 当老师说"开始生成/够了/就这样"之类的信号时，回答一句确认（如"信息已够，可以开始生成"）并停，后续由面板发起正式生成。`,
    ``,
    `最终产物将写入 ${outputDir}（本次请求专属目录），生成阶段会按五步流程（design-doc → spec-match → produce → verify）执行。现在，先输出第一条追问。`,
  ].join("\n");
}

/**
 * 追问后续轮 prompt：回显老师回答，让 Agent 继续问下一题，或识别"开始生成"信号。
 */
export function buildBrainstormAnswerPrompt(answer: string): string {
  return [
    `老师的回答：`,
    answer.trim() || "（老师没有输入内容）",
    ``,
    `请根据这个回答继续追问：`,
    `- 若信息还不完整：按追问规则继续**只问一个**问题（〔question〕...〔/question〕 包裹），问完就停。`,
    `- 需要老师做选择时，把每个选项用 〔option〕...〔/option〕 包裹（放在问题末尾，一个选项一个标记），前端会渲染成可点击按钮，老师点一下即发送；没有真正的选择就不要输出 〔option〕 标记。`,
    `- 若老师明确说"开始生成/够了/就这样"：用一句确认收尾（"信息已够，可以开始生成"）并停，不要展开生成。`,
  ].join("\n");
}

/**
 * "开始生成"轮 prompt：老师确认信息足够。把需求 + 全部追问记录整合给 Agent，
 * 先输出 〔elicit✓〕 总结追问结果，再按现有五步流程完成互动 spec 生成。
 */
export function buildBrainstormGeneratePrompt(args: {
  requirement: string;
  qa: BrainstormQa[];
  lessonTitle: string;
  outputDir: string;
}): string {
  const { requirement, qa, lessonTitle, outputDir } = args;
  const qaRecord = qa
    .map((item, index) => {
      const layer = index + 1;
      return [
        `**Q（第 ${layer} 轮）：** ${item.question}`,
        `**A（老师）：** ${item.answer}`,
        ``,
      ].join("\n");
    })
    .join("\n");
  return [
    `老师确认信息已足够。请把下面的追问记录整合成最终教学需求，然后开始正式生成。`,
    ``,
    `## 老师初始需求`,
    requirement || "（无）",
    ``,
    `## 追问记录（问题 + 回答）`,
    qaRecord || "（无追问记录，按初始需求直接生成）",
    ``,
    `## 目标`,
    `课时/题目：${lessonTitle}`,
    ``,
    `## 方法`,
    `严格按项目 Skill 流程执行：参考 .claude/skills/algorithm-interactive-builder/SKILL.md 与`,
    `references/renderer-selection.md（7 渲染器决策表）；用 glob/grep 快速定位关键信息；`,
    `参照 frontend/src/*Spec.ts 的既有写法（CODE 常量 + 状态克隆 helper + createXxxSpec）。`,
    ``,
    `## 阶段标记契约（必须遵守）`,
    `前端按阶段标记实时显示进度，必须严格按顺序输出：`,
    `1. 先输出 〔elicit〕 + 一句追问总结（问了几轮、确认了什么教学目标/操作方式），随后输出 〔elicit✓〕 标记本轮完成。`,
    `2. 然后依次进入 〔design-doc〕 → 〔spec-match〕 → 〔produce〕 → 〔verify〕，每步开始输出 〔stepkey〕、结束输出 〔stepkey✓〕，一次只出现一个阶段的标记。`,
    ``,
    `## 硬约束`,
    `1. 产物**只写**到 ${outputDir}（相对项目根），文件名如 insertion-sort.ts。`,
    `2. **严禁**修改项目内任何其他文件（现有 spec、模板、课时页、agent-output/ 下其他目录）。`,
    `3. 产物的 import 路径按实际位置写：interactionSpec.ts 在 frontend/src/ 下，从产物所在目录向上走到 frontend/src/ 的层数决定 ../ 数量。`,
    `4. spec 的每步 state 必须是不可变快照；message 中文、动作化、≤20 字；codeLine 指向你打印的代码行。`,
    `5. 必须至少一步含 expectedAction（可交互），首步 kind=ready、末步 kind=complete。`,
    `6. **expectedAction.type 必须对照 references/renderer-selection.md 的"用户动作契约"表**：sequence 只能用 swap/keep/select（没有 drag，拖拽统一用 swap 且 target=要拖的那张卡，且只能放在 kind="compare" 的步骤上）；graph/table/recursion/grid/numberArray/interval 只能用 select（interval 只能放在 kind="decide" 上，跳过用 target="skip-<id>"）。措辞与动作一致。`,
    `7. **createXxxSpec 的参数必须带默认值**（预览页用无参 create() 调用）。`,
    `8. **CODE 常量保持精简**：参考 bubbleSortSpec.ts 的短代码风格，只保留讲算法必需的核心片段（可省 #include/using/main 包壳），每行尽量 ≤34 字符，避免代码面板折行导致高亮行错位。`,
    `9. **codeLine 必须与实际行号一致**：所有行号按 1 起算；最终确定 CODE 后逐行重数一遍每个 codeLine 常量。`,
    `10. verify 阶段跑 npx tsx scripts/check_specs.ts 自证 error 清零，再跑 python scripts/verify_spec_interactive.py <产物路径> 自证浏览器能交互到 complete；两道都过才算完成。`,
    `11. **最后输出话题标题**：verify 完成后，单独输出一行 〔title〕...〔/title〕，用 ≤10 字中文短名概括这个互动实验（如"冒泡排序的交换次数"）。只输出标题本身，不要标点、不要"标题："前缀、不要解释。前端会把它作为历史话题名。`,
    ``,
    `现在开始：先输出 〔elicit〕 + 追问总结，再输出 〔elicit✓〕，随后进入 design-doc。`,
  ].join("\n");
}
