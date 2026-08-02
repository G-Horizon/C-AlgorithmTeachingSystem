# 完整 Demo 冲刺规划

## 文档定位

本文件记录当前可演示基线和下一阶段工程优先级。已完成事实以代码与检查结果为准；长期产品目标见 [需求与实现规划](需求与实现规划.md)，具体启动方式见 [开发指南](开发指南.md)。

## 当前 Demo 基线

已经形成的演示闭环：

1. 学生浏览九章课程，观看已接入动画并阅读讲义和 C++ 示例。
2. 学生进入练习，使用 Monaco 编辑代码并提交 C++17 判题。
3. 页面展示测试结果、最近提交、分层提示和学习进度。
4. Accepted 会在当前浏览器中点亮题目进度。
5. 教师看板聚合提交、通过率、薄弱题、错误分布和 seed 演示学生。

辅助脚本：

- `scripts/student_start.ps1`：启动并打开学生入口。
- `scripts/demo_start.ps1`：启动前后端，可选 seed。
- `scripts/demo_stop.ps1`：按端口识别并停止服务，支持 DryRun。
- `scripts/seed_demo_data.py`：可重复生成 23 条演示提交。
- `scripts/check_demo.ps1`：检查语法、题目 ID、媒体、Demo 数据和可选前端构建。

2026-08-02 已核验：后端 API 冒烟通过，201 个前后端唯一题目 ID 双向一致，媒体引用检查通过（`check_demo.ps1` 覆盖 `curriculum.ts` 前五章内的 90 条引用），前端生产构建成功；此前已用 5187/8017 非默认端口验证了前端 API 地址与后端 CORS 同步。当前课堂互动试用以冒泡排序互动实验为样板，执行计划见 [课堂互动试用版一周排期](课堂互动试用版一周排期.md)。

## 推荐演示流程

准备并启动：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/student_start.ps1 -SeedData
~~~

演示路径：

1. 打开第一章课时，展示视频、概念、步骤和 C++ 映射。
2. 标记课时完成，观察侧边栏与章节进度变化。
3. 进入练习，展示草稿自动保存、分层提示和提交结果。
4. 提交 Accepted 后回到课程页，展示题目点亮与继续学习。
5. 打开 `/stats`，说明数据来自当前 SQLite 提交与可重复 seed，而非真实班级账号。
6. 打开 `/api/judge`，明确当前 adapter 和隔离边界。

演示前验收：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/check_demo.ps1 -Build
~~~

演示结束：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/demo_stop.ps1 -DryRun
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/demo_stop.ps1
~~~

## 下一阶段优先级

### P0：可移植启动与回归

- [x] 将前端 API 根地址改为 Vite 环境变量，将后端 CORS 改为环境变量。
- [x] 增加 `.env.example`，让启动脚本向前后端传递同一组端口。
- [x] 锁定后端依赖，记录支持的 Python 版本。
- [x] 建立 CI：Python 语法/API smoke test、题目 ID/媒体检查、前端构建。
- [x] 为 `check_demo.ps1` 增加清晰的 clean-clone 模式，避免 Demo 数据检查成为默认陷阱。

验收：新克隆仓库只按开发指南即可安装并通过完整检查；修改端口后前端、CORS 和启动脚本仍一致。

### P1：可维护性与自动测试

- 将 `App.tsx` 拆为路由页面、API client、学习进度 storage 和教师统计模块。
- 将超大课程数据按章节继续拆分。
- 为进度计算、localStorage 兼容、统计聚合和题目查找补单元测试。
- 为健康检查、题目查询、提交保存和统计接口补后端测试。
- 选一题建立浏览器端最小端到端链路。

验收：核心状态与 API 有自动测试，页面拆分不改变现有路由和持久化键。

### P2：题目单一事实来源

- 设计共享 manifest 或生成步骤，至少统一题目 ID、标题、难度和限制。
- 继续把前端特有 starter code/教学 focus 与后端隐藏测试分离。
- 增加重复 ID、缺少 guide、空样例和非法时间限制等校验。
- 为每个新增题目保留标准解 Accepted 与代表性错误解非 Accepted 的自动验证。

验收：新增题目不再依赖人工在多个大文件中定位所有重复字段，CI 能发现主要漏配。

### P3：判题安全与容量

- 在 Docker 环境实测现有 DockerJudge。
- 使用固定镜像版本或 digest，容器内非 root，收紧 volume 和文件系统权限。
- 补并发限制、请求大小/频率限制、编译与运行队列、残留容器清理。
- 设计异步 Submission 状态，为外部 OJ adapter 留出轮询模型。

验收：安全文档与实际命令一致，恶意超时、爆输出、运行错误和并发提交有可重复测试。

### P4：真实教学数据

- 设计 student、class、enrollment 和 submission ownership。
- 为教师看板增加班级、章节与日期筛选。
- 将学习进度从 localStorage 同步到账号，同时保留离线策略。
- 明确 seed 数据与真实数据的视觉标识和清理方式。

验收：教师看板不再通过源码标记推断学生身份，查询具有权限与数据范围。

### P5：媒体生产与部署

- [x] 按章节清单补齐 84 个课时的动画接入。
- [x] 补齐九章 84 份逐镜头教学脚本。
- 统一场景、脚本、预览图、成片和课程 ID 的自动映射清单。
- 补齐逐课旁白、字幕与 1080p60 交付成片。
- 评估把大视频从前端 dist 迁移到对象存储/CDN。
- 补静态前端与 FastAPI 的部署方案、日志和备份策略。

验收：内容状态可以自动统计，生产构建不再无条件复制全部视频资产。

## 明确不应混淆的边界

- 章节标记 `ready` 不等于每个课时都有动画。
- seed 教师数据不等于已实现用户/班级系统。
- DockerJudge 已有代码不等于生产级沙箱已经完成。
- 前端构建通过不等于 201 道题的标准解和测试点全部经过自动回归。
- 启动脚本接受端口参数不等于当前前后端已完整支持任意端口。
