<div align="center">

# 青少年 C++ 算法可视化教学系统

### 让抽象算法“看得见、写得出、练得会”，让学习数据真正回到教学现场

**比赛参赛项目 · 可运行全栈 MVP · 面向青少年信奥与算法入门教学**

![React](https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Judge%20API-05998b?logo=fastapi&logoColor=white)
![Manim](https://img.shields.io/badge/Manim-Algorithm%20Animation-1c7ed6)
![C++17](https://img.shields.io/badge/C%2B%2B-17-00599c?logo=cplusplus&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-2f855a)

</div>

![课程动画、讲义和练习同屏呈现](docs/assets/readme/lesson-page.png)

> 这不是一个“动画素材库”，也不是一个“在线题库”。项目把 **算法动画、C++ 代码映射、在线练习、即时判题、分层反馈和教师诊断** 连成同一条学习闭环，让学生从“看懂”真正走到“会写”，也让教师知道下一步该讲什么。

## 30 秒看懂项目

| 已落地规模 | 学习闭环 | 参赛价值 |
| --- | --- | --- |
| **9** 个算法章节 · **84** 个课时 · **201** 个唯一题目 | 动画理解 → 代码映射 → 在线练习 → 即时判题 → 分层反馈 → 教师诊断 | 不是概念方案：前端、后端、动画、判题和数据看板均可本地运行 |
| **84** 个课时已接入 1080p60 Manim 动画 | 题目 Accepted 自动计入学习进度，提交数据回流教师看板 | 统一动画模板与 Judge Adapter 支持规模化扩展和平台接入 |
| **9** 章完整课程体系 | 视频、讲义、示例、练习与复盘在同一课程路径中完成 | 同时解决“算法难理解”和“内容难规模化生产”两类问题 |

## 核心创新：同一知识点的全链路一致映射

![从动画理解到教师诊断的学习闭环](docs/assets/readme/learning-loop-v3.png)

### 1. 从“播放动画”升级为“可交互学习闭环”

动画中的数组格、指针、调用栈、状态转移和递归树，不停留在视觉演示层；它们继续映射到 C++ 变量、循环边界、测试点和练习任务。学生可以沿同一路径完成理解、编码、提交和复盘。

### 2. 用标准化动画组件降低课程生产成本

项目抽象了统一主题、数组单元格、指针、高亮和状态展示组件。课程脚本、Manim 场景、预览图和前端课时数据采用稳定命名与目录约定，降低新增算法动画的重复劳动，使内容生产从“逐条手工制作”走向“模板化扩展”。

### 3. 分层反馈避免“直接看答案”

练习支持逐层提示、题解要点和常见错误：先提示思路，再定位关键变量与边界，最后才进入核心实现。它把“卡住”和“抄答案”之间补上了教学支架，更适合青少年逐步建立算法表达能力。

### 4. 学习数据反向驱动教学

教师看板聚合提交数、通过率、薄弱题目、错误类型和平均尝试次数，并给出下一次课的关注建议。系统由此形成“内容—学习—数据—迭代”的闭环，而不是单向输出课程。

## 真实运行界面

<table>
  <tr>
    <td width="50%"><img src="docs/assets/readme/online-judge.png" alt="Monaco C++ 在线编辑与判题结果" /></td>
    <td width="50%"><img src="docs/assets/readme/teacher-dashboard.png" alt="教师视角提交统计与薄弱点诊断" /></td>
  </tr>
  <tr>
    <td align="center"><b>学生端：</b>C++17 编辑、自动保存、提交、测试点与历史结果</td>
    <td align="center"><b>教师端：</b>通过率、薄弱题、错误分布与教学建议</td>
  </tr>
</table>

更多算法动画预览：

<p align="center">
  <img src="media/previews/quick_sort_preview.png" width="32%" alt="快速排序分区动画" />
  <img src="media/previews/recursion_call_stack_preview.png" width="32%" alt="递归调用栈动画" />
  <img src="media/previews/recurrence_number_tower_preview.png" width="32%" alt="数塔递推状态动画" />
</p>

## 系统架构

![系统架构](docs/assets/readme/system-architecture-v3.png)

核心工程设计：

- 前端使用 React + TypeScript + Vite，提供课程导航、进度、视频、讲义、练习和统计看板。
- 后端使用 FastAPI，提供提交、判题、历史记录、统计和健康检查接口。
- 判题器通过 `JudgeService -> LocalJudge / DockerJudge` 适配，便于从本地演示平滑迁移到隔离沙箱。
- SQLite 记录提交并生成聚合统计；浏览器本地状态为后端不可用场景提供兜底。
- Manim 负责算法动画生产，公共主题和组件保证跨章节视觉一致性。

## 课程覆盖

面向 C++ 青少年算法入门的九章课程体系，每章都包含动画讲解、讲义、C++ 代码示例、在线练习与判题、章节小测与复习闭环：

| 章 | 主题 | 你将学到 |
| ---: | --- | --- |
| 1 | 高精度计算 | 用字符串处理超大整数的四则运算 |
| 2 | 数据排序 | 冒泡、选择、插入、计数、归并、快速排序 |
| 3 | 递推算法 | 数列递推、数塔与状态转移 |
| 4 | 递归算法 | 递归调用栈、递归与分治入门 |
| 5 | 搜索与回溯 | 深度/广度优先搜索、回溯与剪枝 |
| 6 | 贪心算法 | 贪心策略与经典贪心问题 |
| 7 | 分治算法 | 二分、归并与分治思想 |
| 8 | 广度优先搜索 | 队列 BFS、无权最短路与状态扩展 |
| 9 | 动态规划 | 一维/二维 DP、背包与路径计数 |

## 一键运行 Demo

### Windows 学生体验入口

直接双击仓库根目录：

```text
start_student_demo.cmd
```

或在 PowerShell 中运行：

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts/student_start.ps1 -SeedData
```

启动后建议按以下路径演示：

1. 课程页观看高精度加法动画，并查看理解路径与 C++ 代码映射。
2. 进入练习，在 Monaco 编辑器中提交 C++17 代码。
3. 查看测试点、错误类型、最近提交和学习进度变化。
4. 打开 `http://127.0.0.1:5173/stats`，从教师视角查看薄弱题与错误分布。

### 分步启动

前端：

```powershell
cd frontend
npm ci
npm run dev
```

后端：

```powershell
cd backend
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

一键启动支持自定义端口，脚本会同步配置前端 API 地址和后端 CORS：

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts/student_start.ps1 -FrontendPort 5187 -BackendPort 8017
```

手动分终端开发时，可参考根目录 `.env.example` 设置 `VITE_API_BASE_URL` 与 `APP_CORS_ORIGINS`；前端会从仓库根目录读取 `.env`，后端可通过 Uvicorn 的 `--env-file ../.env` 加载同一文件。

常用地址：

```text
学生端：http://127.0.0.1:5173
教师看板：http://127.0.0.1:5173/stats
健康检查：http://127.0.0.1:8000/api/health
判题能力：http://127.0.0.1:8000/api/judge
```

### 通过内网穿透（Cloudflare Tunnel）远程访问（可选）

本地服务跑起来后，可以用 Cloudflare Quick Tunnel 把前端和后端暴露到公网，方便用手机或校园网外的设备演示。Quick Tunnel 免费、无需账号，但 URL 是随机域名、**每次重启都会变化**，且无可用性保证，仅适合演示。

一键启动隧道（前端 5173 + 后端 8000）：

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts/start_tunnels.ps1
```

启动后从 `logs/tunnel-frontend.log` 与 `logs/tunnel-backend.log` 中读取最新的 `https://<xxx>.trycloudflare.com` 地址。当前运行的示例（重启后会变化，仅作格式参考）：

```text
学生端（前端隧道）：https://sing-img-erik-hint.trycloudflare.com
后端 API（健康检查）：https://memorabilia-reminder-insider-self.trycloudflare.com/api/health
```

外部访问要能正常提交判题，前端必须知道后端地址：把后端隧道 URL 写入仓库根目录 `.env.local`，再重启前端 dev server：

```text
VITE_API_BASE_URL=https://<backend-tunnel>.trycloudflare.com
```

`frontend/vite.config.ts` 已配置 `allowedHosts: [".trycloudflare.com"]` 并从仓库根目录读取 env，配置后直接可用。

演示前完整检查：

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts/check_demo.ps1 -CleanClone
```

### 视频流媒体（HLS 分段加载）

课程视频支持两种提供方式，前端自动优先选择分段流：

- **流媒体分段加载（默认）**：`media/videos/**/<Name>.hls/` 下的 `index.m3u8` + `seg-*.ts` 分片。浏览器通过 hls.js 按需拉取小分片，仅下载当前播放位置附近的数据，并可服用缓存，显著分散服务器带宽压力。Safari 使用原生 HLS。
- **MP4 回退（充当保障）**：若对应 `.hls` 目录不存在或分段流加载失败，前端自动回退到原始 MP4 直连（服务器仍支持 HTTP Range 分段传输）。

一键生成全部课程视频的 HLS 分片（需要 ffmpeg 在 PATH 中，`-c copy` 不重新编码，速度快且画质不变）：

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts/build_hls.ps1
```

生成的 `.hls` 目录属于可再生构建产物，已添加至 `.gitignore`，新克隆后跑一次上述脚本即可恢复流媒体功能。

## 关键能力清单

- 9 章课程导航、章节进度、继续学习入口与课时完成状态。
- Manim 动画播放、知识标签、理解路径和 C++ 示例映射。
- 冒泡排序互动实验（PixiJS）：儿童友好版 V2 提供单条大字提示、可拖元素呼吸光晕、轮次圆点进度、错误引导高亮与完成庆祝；课时默认先播放同一组数据的视频演示，再无缝交接到手动操作，支持跳过演示、再看视频和独立视频兜底；拖拽数字、分步执行、自动演示与当前代码行同步。
- 选择排序互动实验（PixiJS）：与冒泡排序共用同一套课时流程（视频 → 交接 → 手动操作 → C++ 思路复述），支持扫描最小值、就位拖拽、无需交换时的纠错回弹、自动演示、分步执行与当前代码行同步。
- 课时内“学习路径”缩略图切换器：演示与互动 → 讲义与代码 → 章节练习 → 收束小测 → 下一课；已通关部分显示绿色对勾并可回看，后续部分按通关进度逐步解锁。
- 全局亮色 / 暗色主题与 `/settings` 设置页：主题、默认演示速度、视频自动播放与侧栏展开状态持久化到 `localStorage`，Monaco 编辑器随应用主题同步切换。
- 动画生成控制台（`/generate`）：选择“教研提需 / 习题求解”模式，Agent 按 Skill 五步流程逐步执行并实时展示思考摘要，输出标准事件契约 `{ step, status, summary }`，为 OpenCode 真实接入预留接口。
- Monaco C++17 编辑器、草稿自动保存与一键提交。
- 公开测试点输入输出对比、Accepted / Wrong Answer / Compile Error 等状态。
- 后端提交历史与浏览器本地兜底。
- 分层提示、题解要点、常见错误与章节回刷题包。
- 章节总结测验、掌握清单和复习闭环。
- 提交统计、薄弱题排行、错误类型分布、学生练习观察和教学建议。
- Judge Adapter 接口，可在本地进程与 Docker 判题器之间切换。
- 可重复生成的 Demo 数据和一键启停 / 检查脚本。

## 项目结构

```text
frontend/                 React + TypeScript 学习前台
backend/app/              FastAPI、内容、提交与统计 API
backend/app/judge/        LocalJudge / DockerJudge 适配层
manim/common/             动画主题与可复用组件
manim/scenes/             高精度、排序、递推、递归等动画场景
media/previews/           课程预览图
media/videos/             480p15 / 1080p60 成片
docs/视频脚本/            逐镜头课程制作脚本
scripts/                  启停、检查、数据种子与批量渲染
```

## 开发文档

- [文档索引](docs/README.md)：区分当前工程说明、路线规划和内容生产资料。
- [开发指南](docs/开发指南.md)：环境、安装、启停、验证、题目与动画扩展流程。
- [架构与数据约定](docs/架构与数据约定.md)：前后端数据源、API、持久化和当前限制。
- [新对话接续提示](docs/新对话接续提示.md)：并行开发或新对话的精简接手上下文。
- [判题隔离与 OJ 接入规划](docs/判题隔离与OJ接入规划.md)：LocalJudge、DockerJudge 与外部 OJ 的安全边界。

开发检查建议使用：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/check_demo.ps1 -SkipDemoData -Build
```

## 工程边界与下一步

为了让参赛材料可核验，本项目明确区分已实现能力与生产化目标：

- 当前默认 `JUDGE_ADAPTER=local-process` 仅用于本地 MVP 演示；正式部署应启用 Docker 沙箱或外部 OJ Adapter。
- 教师看板当前基于提交记录与演示学生标记聚合；下一阶段将接入真实账号、班级与时间范围筛选。
- 搜索与回溯 10 个课时、贪心 10 个课时、分治 8 个课时、BFS 9 个课时与动态规划 12 个课时均已完成动画接入。
- 课堂试点以冒泡 / 选择排序互动实验为样板，继续扩展其他排序课时；执行计划见 [课堂互动试用版一周排期](docs/课堂互动试用版一周排期.md)。
- 后续重点是行为埋点、个性化复习路径、容器化部署与真实课堂试点评估。

## 参赛项目的一句话价值

> 用可复用的算法动画把抽象过程讲清楚，用在线判题把“看懂”转化为“会写”，再用学习数据帮助教师把下一次课讲得更准。

## License

[MIT License](LICENSE)
