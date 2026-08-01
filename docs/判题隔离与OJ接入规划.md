# 判题隔离与 OJ 接入规划

## 当前实现

后端通过统一 adapter 选择判题器：

~~~text
POST /api/submissions
  -> JudgeService
       ├─ LocalJudge（默认）
       └─ DockerJudge（JUDGE_ADAPTER=docker）
  -> SubmissionStore
  -> SQLite
~~~

相关文件：

- `backend/app/judge/base.py`：`JudgeAdapter` Protocol。
- `backend/app/judge/service.py`：读取环境变量并创建 adapter。
- `backend/app/judge/local_judge.py`：宿主机 g++ 与本地进程。
- `backend/app/judge/docker_judge.py`：一次性 Docker 容器。
- `backend/app/main.py`：API 与服务装配。

`GET /api/judge` 会返回 adapter 名称、隔离级别、语言和运行备注。环境变量在应用导入时读取，切换后需要重启后端。

## LocalJudge 边界

LocalJudge 当前提供：

- `g++ -std=c++17 -O2` 编译；
- 每次提交独立临时目录；
- 编译超时与每个测试点运行超时；
- 20,000 字符输出截断；
- Accepted、Wrong Answer、Compile Error、Runtime Error、Time Limit Exceeded。

它不提供：

- 文件系统隔离；
- 网络和系统调用隔离；
- 内存、进程树或 CPU 总量限制；
- 非特权身份和宿主机保护；
- 并发队列或提交限流。

因此 LocalJudge 只允许在可信的本地开发和封闭 Demo 中使用，绝不能直接接收公开互联网的不可信源码。

## DockerJudge 现状

当前第一版已经真实实现，不只是接口骨架。每次编译和运行都会执行 `docker run --rm`，主要参数包括：

- `--network none`
- `--cpus 1`
- `--memory <题目限制>m`
- `--pids-limit 64`
- 唯一容器名
- 宿主机超时后尝试 `docker rm -f`

默认镜像为 `gcc:13`，可通过 `JUDGE_DOCKER_IMAGE` 修改。

仍需加固的事实：

- 工作目录当前用可写 volume 挂载，不是只读源码挂载。
- 容器未显式使用非 root 用户。
- 未启用只读根文件系统、capability drop、seccomp/AppArmor 配置或 tmpfs。
- 编译和运行复用同一工作目录，隔离策略仍较粗。
- 镜像使用可变 tag，未固定 digest，也没有镜像供应链校验。
- 没有并发控制、全局资源配额、队列和审计日志。
- Windows Docker Desktop 的挂载与资源限制语义需要单独实测。

因此它比 LocalJudge 隔离更强，但当前仍不是可公开部署的生产沙箱。

## 本地验证

先确认 Docker daemon 与镜像：

~~~powershell
docker version
docker pull gcc:13
~~~

再启动 Docker adapter：

~~~powershell
$env:JUDGE_ADAPTER = "docker"
$env:JUDGE_DOCKER_IMAGE = "gcc:13"
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
~~~

检查 adapter：

~~~powershell
Invoke-RestMethod http://127.0.0.1:8000/api/judge
~~~

至少验证以下提交：

1. 正确 C++17 解：Accepted。
2. 语法错误：Compile Error。
3. 错误输出：Wrong Answer。
4. 无限循环：Time Limit Exceeded，且容器被清理。
5. 非零退出：Runtime Error。
6. 大量输出：结果被截断且宿主机稳定。
7. 多个并发提交：记录资源占用和失败方式；在限流完成前不要用于真实课堂并发。

仓库当前没有自动化 DockerJudge 回归测试，验证结果应记录环境、镜像 ID、Docker 版本和宿主系统。

## 推荐加固顺序

1. 为 LocalJudge 增加显著的开发模式保护，避免生产配置误启用。
2. 给 DockerJudge 建立自动 smoke test 和残留容器检查。
3. 固定镜像 digest，在镜像中预建非 root 编译/运行用户。
4. 拆分只读输入与可写构建输出，启用只读根文件系统和受限 tmpfs。
5. drop capabilities，配置 no-new-privileges、seccomp/AppArmor，并验证 Windows/Linux 差异。
6. 增加提交限流、并发 semaphore、任务队列、全局超时和审计日志。
7. 在 Linux 宿主机上进行恶意样例与压力测试。
8. 达到明确安全验收后，才允许不可信用户使用。

Docker 不是自动等于安全沙箱。若项目需要较高隔离等级，应评估专用判题服务、微虚拟机或成熟 OJ，而不是只继续堆叠 `docker run` 参数。

## 外部 OJ Adapter

外部 OJ 更适合已有题库、成熟沙箱和大并发场景。建议新增 `ExternalOjJudge`，但现有同步 `JudgeAdapter.judge() -> SubmissionResult` 不足以表达排队和轮询。

推荐状态流：

~~~text
本地创建 submission（Queued）
  -> 提交到外部 OJ，保存 remote_submission_id
  -> 后台轮询 Pending / Running
  -> 状态映射为本系统枚举
  -> 保存最终结果和可展示详情
~~~

接入前必须确认：

- 本地 `problem_id` 与外部题目 ID 的版本化映射；
- 认证凭据存放和轮换；
- 幂等键、重试、超时和回调验签；
- 状态枚举与编译输出、测试点详情的可见范围；
- 限流、队列、费用和服务不可用时的降级；
- 学生身份、班级归属、数据保留和隐私要求。

## 数据模型影响

外部 OJ 或异步 Docker 队列需要扩展提交表，至少考虑：

- `judge_adapter`
- `status` 的 Queued / Running / final 状态
- `remote_submission_id`
- `created_at`、`started_at`、`finished_at`
- `student_id`、`class_id`
- 重试次数、错误码和审计字段

当前 SQLite 只有同步最终结果，且没有迁移框架。实施前应先补 schema migration，避免靠修改 `CREATE TABLE IF NOT EXISTS` 处理已有数据库。
