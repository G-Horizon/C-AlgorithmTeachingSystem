---
name: algorithm-manim-builder-opencode
description: 【opencode /generate 视频生成专用副本】制作面向 4-6 年级学生的算法课 Manim 教学视频的完整生产流程（六步）。与 Claude Code 版的 .claude/skills/algorithm-manim-builder/SKILL.md 唯一差异在「渲染」：本副本把 480p15 渲染到隔离目录 <hex>/media/，用后台进程 + 轮询避免撞 opencode bash 工具超时（~15 分钟）。refs/templates/scripts 复用 .claude/skills/algorithm-manim-builder/ 原目录。
---

# 算法视频生产 Skill（opencode /generate 专用副本）

把"一个教学想法"变成风格统一的 Manim 教学视频，渲染到请求专属隔离目录 `<hex>/media/`。六步流程与 Claude Code 原版一致（追问 → 设计文档 → 骨架匹配 → 场景生产 → 渲染 → 自验），**唯一差异是渲染方式**：原版在前台直接跑 `python -m manim`，本副本改用**后台进程 + 轮询**，因为 opencode 的 bash 工具约 15 分钟超时会杀掉长渲染任务（如 8×8 回溯这类上千事件的场景 15 分钟渲不完）。**本副本只被 `/generate` 视频生成（opencode）使用；Claude Code 手工制作视频仍用原版 SKILL.md，两版渲染章节不可互相替换。**

## 职责边界

- 负责：分层追问、视频设计文档、骨架匹配、Manim 场景生产、480p15 预览渲染（后台+轮询）、自验与交接。
- 不负责：1080p60 交付渲染（`scripts/render_hd_videos.ps1` 由开发者按需跑）、前端互动（属 `algorithm-interactive-builder`）、旁白/字幕后期。
- 不展示：模型的隐藏思维链。对学生、教研和 Agent 面板只输出可审阅的步骤摘要、结论、验证结果和下一步动作。

## 核心流程：六步工作流

每一步都以"步骤摘要"开始和结束（见下方契约），摘要面向人（教研老师/评审/前端 Agent 面板），不是内部笔记。

| 步骤 | 名称 | step 键 | 输入 | 产出 |
| --- | --- | --- | --- | --- |
| 1 | 追问 | `elicit` | 课程想法 | 分层问答记录（自问自答） |
| 2 | 视频设计文档 | `design-doc` | 问答记录 | `<hex>/视频设计.md`（含渲染时长预估） |
| 3 | 骨架匹配 | `skeleton-match` | 设计文档 | 骨架选择清单 |
| 4 | 场景生产 | `produce` | 设计 + 骨架 | `<hex>/<topic>_scene.py` |
| 5 | 渲染 | `render` | 场景代码 | `<hex>/media/.../480p15/<Class>.mp4`（后台+轮询） |
| 6 | 自验与交接 | `verify` | 成片 + 帧 | `<hex>/自验清单.md` → 交接说明 |

### 步骤摘要契约（Agent 面板对接格式）

每步开始输出：

```json
{ "step": "elicit", "status": "running", "summary": "追问中：澄清教学目标与镜头安排……" }
```

每步结束输出：

```json
{ "step": "elicit", "status": "done", "summary": "已确认目标为……产出追问记录" }
```

- step 键固定：`elicit` → `design-doc` → `skeleton-match` → `produce` → `render` → `verify`。
- `status` 只用 `pending`、`running`、`done`；`summary` 是 1~3 句人话，不展示内部思考。

## 第一步：追问（elicit）

按 `.claude/skills/algorithm-manim-builder/refs/追问问题集.md` 的 7 层问题**自问自答 3~5 句**给出推荐（教学目标是核心）：教学目标 → 受众 → 关键状态 → 镜头分镜 → 节奏 → 视觉/代码映射 → 验收。一次聚焦一个主题。

**标记纪律（前端按阶段标记实时显示进度，必须遵守）**：

1. **必须先输出开始标记 `〔elicit〕`**，再写自问自答内容，最后才输出 `〔elicit✓〕`。三者不能合并成一条消息、更不能直接跳 `〔elicit✓〕`——否则前端"思路追问"步没有内容可显示，用户会以为追问没发生。
2. 自问自答要**写成可读的人话**，把每一层的结论都展示出来（如"受众：4~6 年级，动画要慢；关键状态：已放的皇后 + 冲突检测；镜头：棋盘逐行放子 + 回溯闪回"），不要只给一句结论或只输出"已完成"。
3. 不展示的是**隐藏思维链**（内部推理过程），不是追问结论——追问结论本身就是本步的产出，必须展示。

## 第二步：视频设计文档（design-doc）

按 `.claude/skills/algorithm-manim-builder/templates/视频设计文档模板.md` 整理为 `<hex>/视频设计.md`，六段：教学定位 / 镜头分镜 / 呈现层设计 / 代码映射 / 节奏 / 验收。设计文档是场景生产的唯一依据；生产中发现问题回到这一步改设计，而不是绕过它。

**节奏段必须含渲染成本预估**（本副本硬性要求，防渲染超时）：
- 成片秒数 = Σ 每镜头/每事件的 `wait` 秒（含 `Create`/`FadeIn`/`FadeOut` 等动画的标称时长）。
- 渲染秒数 ≈ 成片秒数 × **3~8**（480p15 实时系数，动画越多系数越大）。
- **渲染预估 > 8 分钟必须降级**：把冲突检测/重复过程段快放（`wait` 减到 0.1~0.2s）、合并多余停留，控制成片 ≤ 3 分钟、渲染 ≤ 8 分钟，否则不进入渲染。

## 第三步：骨架匹配（skeleton-match）

读设计文档的"呈现层设计"段，用 `manim/common/skeleton.py` 的 `select_skeleton()`（或对照 `.claude/skills/algorithm-manim-builder/refs/视频风格规范.md` §7 决策表）选骨架：

1. 主对象形态 → 骨架类别：数组/数列 → **A 数组排序**；表格/状态格 → **B 表格递推**；树/递归栈 → **C 树递归**；网格/搜索 → **D 网格搜索**。
2. 记录要用的公共件清单（scene_shell / code_panel / stage_bars / array_widgets / theme）。
3. 拿不准给 2~3 个候选再定；都不匹配报告"需新增骨架"，不强行套版。

**规范是可替换的知识库**：与骨架冲突时先改骨架库/规范，不在单场景里凑合。

## 第四步：场景生产（produce）

按 `.claude/skills/algorithm-manim-builder/templates/视频生产清单.md` 第 4 步逐项生产。核心原则：

- **镜头方法先行**：按镜头分镜表把场景拆成 `show_intro()` / `show_model()` / `show_process()` / `show_code_mapping()` 等一个镜头一个方法，镜头顺序 = 代码结构顺序。
- **套骨架 + 引用公共件**：从对应骨架复制结构，替换数据/算法步骤/指针；凡公共件已有能力一律 import，不手写重复实现。
- **风格统一锚点**：画面分区、状态色语义、代码面板位置、指针与下标分层全部来自 `.claude/skills/algorithm-manim-builder/refs/视频风格规范.md`。
- **学生可见代码 = C++**：完整可读的 C++ 片段（花括号、分号、`int`、`++`、`vector`、`swap`），绝不出现 Python 语法；3~10 行，480p15 仍可读。
- **保留旧版**：重做时旧场景文件保留不删，新场景用新文件名（如 `_v2`）。
- **静态自检**：生产完成、渲染前跑：

  ```powershell
  python .claude/skills/algorithm-manim-builder/scripts/check_scene_skeleton.py <hex>/<topic>_scene.py
  ```

  输出 `PASS` 才进入渲染；FAIL 先修复。

## 第五步：渲染（render）——后台进程 + 轮询（本副本核心）

预览成片（480p15 审片版）渲染到隔离目录 `<hex>/media/`，**用后台进程启动，秒级返回，不让 bash 命令长时间阻塞**——否则渲染任务会撞上 opencode bash 工具约 15 分钟的超时被强杀（历史上 8×8 回溯 981 事件 15 分钟渲不完，进程被杀、成片丢失）。

1. **渲染成本核对**：design-doc 已算渲染预估，> 8 分钟先按降级方案快放，不硬渲。
2. **后台启动渲染**（cwd 是项目根；命令**必须单行、无管道、无重定向、无引号嵌套、无 `&&` 或分号**，路径用正斜杠、参数用逗号数组、窗口隐藏）：

   ```powershell
   Start-Process python -ArgumentList '-m','manim','-ql','<hex>/<topic>_scene.py','<Topic>Visualization','--media_dir','<hex>/media','--progress_bar','none','-v','error' -RedirectStandardError '<hex>/render.err.log' -WindowStyle Hidden
   ```

   命令立即返回（秒级）。日志写 `<hex>/render.err.log`（错误信息），成片落点 `<hex>/media/videos/<topic>_scene/480p15/<Topic>Visualization.mp4`。
3. **轮询成片**：每查一次等 ~30s 再查，最多 ~25 分钟：

   ```powershell
   Test-Path <hex>/media/videos/<topic>_scene/480p15/<Topic>Visualization.mp4
   ```

   `True` → 渲染完成，进 verify；`False` 继续等。
4. **失败诊断**：进程已退出但还没有成片 → 读渲染日志定位报错：

   ```powershell
   Get-Content <hex>/render.err.log -Tail 40
   ```

   修复场景后重跑第 2 步。渲染期间如果本会话被中断，重连后**先 `Test-Path` 查 mp4**：已有成片直接进 verify、不要重渲；没有成片再重跑第 2 步。
5. 渲染成功但疑似内容问题 → 抽 3~5 帧到 `<hex>/frames/`（命令同样保持单行无管道）。

## 第六步：自验与交接（verify）

- **先跑文字碰撞箱检测**（客观判定重叠，不依赖像素抽帧的人眼判断）：

  ```powershell
  python .claude/skills/algorithm-video-quality-reviewer/scripts/check_text_collisions.py <hex>/<topic>_scene.py <Topic>Visualization
  ```

  默认 `sparse` 模式覆盖每个动画终态的静止共存，输出"未发现文字碰撞箱重叠"（退出码 0）才进入下一项；**不要跑 `--mode full`（逐帧，耗时）**。检测到碰撞直接回生产步修布局，不靠抽帧判断。
- 用 ffmpeg 抽 3~5 帧到 `<hex>/frames/`，逐项记录 `PASS / P0 / P1 / P2`（布局 / 语义 / 节奏 / 代码 / 终态 / 一致性）。
- **修复策略**：P0/P1 回到生产步修脚本；不掩盖问题（不用延长等待、缩小全部对象、隐藏问题对象掩盖）。
- **复验**：修复后重新渲染 480p15（同第 5 步后台方式）→ 重抽同一组帧 → 逐项对照原报告，直到无 P0/P1。
- **交接 reviewer**：自验无 P0/P1 后**只输出交接说明**，把成片/设计文档/场景路径留在摘要里，**不运行 reviewer 做完整审片**（会无限审片导致超时）——交接由人在产物页完成。
- 完成标志：六步跑完 + 自验无 P0/P1 + 设计文档/场景代码/成片 mp4/自验清单落盘 `<hex>/`。

## 与现有 skill 的关系

- `algorithm-video-quality-reviewer`：负责 Manim 视频脚本、学生可见代码、布局、节奏、渲染版本和代表性帧审查。builder 自验后交接给 reviewer 终审；reviewer 不负责生产。
- `algorithm-interactive-builder`：负责前端互动。已有视频作为其连续体验的前置素材；builder 不越权生产互动。

## 复用范围

- 新视频：任意课时补 Manim 教学视频（排序/递推/递归/搜索/分治……）。
- 翻新：给现有风格不统一的场景按骨架+公共件重做（旧文件保留，新文件名接入）。
- 素材复用：本副本只含 SKILL.md；`refs/`、`templates/`、`scripts/` 全部复用 `.claude/skills/algorithm-manim-builder/` 原目录（上文的绝对路径即引用原目录），单点维护，不复制第二份脚本。
