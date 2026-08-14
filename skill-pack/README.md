# 算法可视化演示 · Skill 技能包

本目录是项目三个算法教学 Skill 的**归档副本**，与 `.claude/skills/` 下的源版本内容一致。
用于把「互动实验生产 + 视频生产 + 视频质量审查」这套方法论随仓库分发 / 归档。

> ⚠️ **工作副本在 `.claude/skills/`**：Agent 实际加载的是那里。改 skill 请改 `.claude/skills/`
> 下的对应目录；本目录只是归档，如需同步把改动复制回来即可。

---

## 三个 Skill 一览

| Skill | 做什么 | 适用场景 |
|---|---|---|
| **algorithm-interactive-builder** | 把「教学想法 / 一道题」做成 4-6 年级孩子能动手玩的**前端互动实验**（React + PixiJS/DOM，步骤引擎 + 儿童友好界面 + 代码行同步 + 课时接入） | 「把 X 做成互动实验」「改进某个互动体验」 |
| **algorithm-manim-builder** | 把「教学想法 / 分镜脚本」做成**风格统一的 Manim 教学视频**（分层追问 → 设计文档 → 骨架模板 → 480p15 审片自验） | 「把 X 做成教学视频」「参考冒泡排序做一支新视频」 |
| **algorithm-video-quality-reviewer** | **审查** Manim 视频质量：脚本、学生可见 C++ 代码、动画节奏、视觉碰撞、信息层级、双分辨率成片，输出可执行修复 + 验收报告 | 「审一下这支视频」「字幕/指针/下标重叠了」 |

三者构成项目的**双生产链路**：视频生产 → 质量审查 → 互动实验（视频作为互动流程的兜底/入口）。

---

## 在哪个环境用

| 环境 | 是否可用 | 说明 |
|---|---|---|
| **Claude Code** | ✅ | 项目 `.claude/skills/` 是 Claude Code 的**项目级 Skill 目录**（SKILL.md frontmatter 规范）。Claude 按 description 自动匹配触发，也可用 `/skill 名` 手动调用 |
| **opencode** | ✅ | `opencode.json` 里 `skills.paths: ["./.claude/skills"]` 指向同一目录，opencode 的 agent 启动时也会加载；`/generate` 生成控制台的 prompt 会**显式引用** `algorithm-interactive-builder` 的流程与规范，由 opencode agent 在项目根执行 |

也就是说：**同一份 skill 定义，Claude Code 和 opencode 都能读**——
- Claude Code 侧重「开发者直接让 Claude 干活」（人工对话 / 自动化生产）。
- opencode 侧重「/generate 面板里 Agent 自动分步生成互动 spec」（通过 prompt 里的 SKILL.md 引用）。

## 每个 Skill 怎么用

### 1. algorithm-interactive-builder（互动实验生产）
- **干**：思路引导（追问/AI 自解）→ 交互设计文档 → 规范匹配（7 渲染器决策）→ React 互动组件 → 课时接入 → 浏览器回归验收。
- **入口**：`SKILL.md`（五步工作流 + 阶段标记契约）；`references/renderer-selection.md`（7 渲染器选型）；`refs/追问问题集.md`（分层盘问）；`templates/`（设计文档/生产清单/课时模板）。
- **直接说**：「把冒泡排序做成互动实验」「改进一下选择排序的交互」→ Claude/opencode 会自动走这套流程。

### 2. algorithm-manim-builder（视频生产）
- **干**：分层追问 → 视频设计文档 → 选骨架模板 → Manim 场景（复用公共件库）→ 480p15 审片自验 → 交接质量审查。
- **入口**：`SKILL.md`（六步工作流）；`refs/视频风格规范.md`（统一风格）、`refs/追问问题集.md`；`scripts/check_scene_skeleton.py`（骨架自检）；`templates/`。
- **直接说**：「按冒泡排序的风格给贪心做一支视频」「完善递归的视频动画」。

### 3. algorithm-video-quality-reviewer（质量审查）
- **干**：读场景脚本/分镜/代码映射 → 检查学生可见 C++ 与动画语义、节奏、碰撞、信息层级 → 审 480p15/1080p60 帧 → 输出严重度排序缺陷 + 修复 + 复验清单。
- **入口**：`SKILL.md`；`refs/冒泡排序质量基准.md`（可读可教可复用的基准）；`scripts/check_student_code.py`（代码语义检查）、`scripts/check_text_collisions.py`（文字碰撞检测）；`templates/`（验收清单/审查报告）。
- **直接说**：「用冒泡排序的标准审一下这支视频」「检查视频里字幕和指针有没有重叠」。

---

## 目录结构（每个 skill 都是 SKILL.md + 配套资源）

```
skill-pack/
├── README.md                          ← 本说明
├── algorithm-interactive-builder/
│   ├── SKILL.md                       ← 主流程（五步工作流 + 阶段标记契约）
│   ├── references/renderer-selection.md
│   ├── refs/（追问问题集 / 伪设计规范）
│   └── templates/（设计文档 / 生产清单 / 课时模板 / 习题模板）
├── algorithm-manim-builder/
│   ├── SKILL.md                       ← 主流程（六步工作流）
│   ├── refs/（视频风格规范 / 追问问题集）
│   ├── scripts/check_scene_skeleton.py
│   └── templates/（设计文档 / 生产清单）
└── algorithm-video-quality-reviewer/
    ├── SKILL.md                       ← 审查流程
    ├── refs/冒泡排序质量基准.md
    ├── scripts/（check_student_code / check_text_collisions）
    └── templates/（验收清单 / 审查报告）
```
