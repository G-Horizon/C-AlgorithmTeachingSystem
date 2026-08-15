import os

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from starlette.middleware.gzip import GZipMiddleware

from app.agent import AGENT_OUTPUT_DIR, _safe_username, manager as agent_manager
from app.content.problems import Problem, get_problem, list_problems
from app.judge.service import create_judge_service
from app.schemas import (
    AgentMessageRequest,
    AgentProviderRequest,
    AgentSessionRequest,
    JudgeInfo,
    ProblemDetail,
    ProblemSubmissionStats,
    ProblemSummary,
    RequirementRequest,
    RunRecordRequest,
    RunStageRequest,
    SampleCase,
    SubmissionRecord,
    SubmissionRequest,
    SubmissionResult,
    SubmissionStatsSummary,
    StatusCount,
)
from app.storage import SubmissionStore


app = FastAPI(title="算法可视化教学系统临时 OJ", version="0.1.0")
judge = create_judge_service()
submission_store = SubmissionStore()


class GZipExceptSSE(GZipMiddleware):
    """GZip 压缩除 SSE 事件流外的响应。

    主 chunk 5.2MB、Monaco worker 6.8MB，未压缩传输极慢；gzip 后可降到 ~1.4MB。
    /api/agent/events 是 SSE 长连接流式响应：压缩会缓冲 gzip 块、破坏事件边界，
    导致前端 EventSource 收不到实时事件，必须放行。
    """

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("path", "").startswith("/api/agent/events"):
            await self.app(scope, receive, send)
            return
        await super().__call__(scope, receive, send)


DEFAULT_CORS_ORIGINS = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
)


def _cors_origins() -> list[str]:
    configured = os.getenv("APP_CORS_ORIGINS", "")
    origins = [origin.strip().rstrip("/") for origin in configured.split(",") if origin.strip()]
    # 本地教学工具：未显式配置时允许任意来源，避免从局域网 IP / vite 其它端口
    # 访问时 preflight 被拒，浏览器 fetch 抛 "TypeError: Failed to fetch"。
    return origins or ["*"]


_cors_origins_resolved = _cors_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins_resolved,
    # Starlette 不允许 "*" 与 credentials=True 组合（preflight 会被拒）；
    # 本地工具不需要 Cookie 凭据，用通配时关闭 credentials。
    allow_credentials="*" not in _cors_origins_resolved,
    allow_methods=["*"],
    allow_headers=["*"],
)
# 后 add 的中间件在外层：GZip 放最后 → 最外层，先于 CORS/路由压缩响应。
# minimum_size=1024：小于 1KB 的小响应（登录/判题 JSON）不压缩，只压大 JS/CSS。
app.add_middleware(GZipExceptSSE, minimum_size=1024)


@app.on_event("startup")
def _startup_feishu_events() -> None:
    """启动飞书长连接订阅线程（IP-05 群内 @机器人提需闭环）。

    未配置 FEISHU_APP_ID/SECRET 时 ensure_running() 内部静默跳过；
    任何异常吞掉，不影响主服务启动。
    """
    try:
        from app.feishu import events as feishu_events
        feishu_events.ensure_running()
    except Exception:
        pass


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/judge", response_model=JudgeInfo)
def judge_info() -> JudgeInfo:
    return judge.info


@app.get("/api/problems", response_model=list[ProblemSummary])
def problems() -> list[ProblemSummary]:
    return [_problem_summary(problem) for problem in list_problems()]


@app.get("/api/problems/{problem_id}", response_model=ProblemDetail)
def problem_detail(problem_id: str) -> ProblemDetail:
    problem = get_problem(problem_id)
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found.")
    return _problem_detail(problem)


@app.get("/api/submissions", response_model=list[SubmissionRecord])
def submissions(
    problem_id: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
) -> list[SubmissionRecord]:
    if problem_id and get_problem(problem_id) is None:
        raise HTTPException(status_code=404, detail="Problem not found.")

    return submission_store.list(problem_id=problem_id, limit=limit)


@app.get("/api/submissions/{submission_id}", response_model=SubmissionRecord)
def submission_detail(submission_id: str) -> SubmissionRecord:
    record = submission_store.get(submission_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Submission not found.")
    return record


@app.get("/api/stats/submissions", response_model=SubmissionStatsSummary)
def submission_stats() -> SubmissionStatsSummary:
    stats_by_problem = submission_store.stats_by_problem()
    problem_stats: list[ProblemSubmissionStats] = []

    total_submissions = 0
    accepted_submissions = 0
    latest_submitted_at: str | None = None

    for problem in list_problems():
        raw = stats_by_problem.get(problem.id, {})
        total = int(raw.get("total_submissions", 0))
        accepted = int(raw.get("accepted_submissions", 0))
        last_submitted_at = raw.get("last_submitted_at")
        last_accepted_at = raw.get("last_accepted_at")
        status_counts = raw.get("status_counts", [])

        total_submissions += total
        accepted_submissions += accepted
        if isinstance(last_submitted_at, str) and (
            latest_submitted_at is None or last_submitted_at > latest_submitted_at
        ):
            latest_submitted_at = last_submitted_at

        problem_stats.append(
            ProblemSubmissionStats(
                problem_id=problem.id,
                title=problem.title,
                difficulty=problem.difficulty,
                total_submissions=total,
                accepted_submissions=accepted,
                acceptance_rate=_acceptance_rate(accepted, total),
                last_submitted_at=last_submitted_at if isinstance(last_submitted_at, str) else None,
                last_accepted_at=last_accepted_at if isinstance(last_accepted_at, str) else None,
                status_counts=[
                    StatusCount(status=str(item["status"]), count=int(item["count"]))
                    for item in status_counts
                    if isinstance(item, dict) and "status" in item and "count" in item
                ],
            )
        )

    return SubmissionStatsSummary(
        total_submissions=total_submissions,
        accepted_submissions=accepted_submissions,
        acceptance_rate=_acceptance_rate(accepted_submissions, total_submissions),
        active_problems=sum(1 for item in problem_stats if item.total_submissions > 0),
        latest_submitted_at=latest_submitted_at,
        problems=problem_stats,
    )


@app.post("/api/submissions", response_model=SubmissionResult)
def submit(payload: SubmissionRequest, request: Request) -> SubmissionResult:
    if payload.language != "cpp":
        raise HTTPException(status_code=400, detail="Only cpp is supported in the MVP judge.")

    problem = get_problem(payload.problem_id)
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found.")

    result = judge.judge(problem, payload.source_code)
    saved = submission_store.save(payload.source_code, result)
    _sync_learning_record(get_current_username(request), problem, saved)
    _notify_accepted_card(problem, result)
    return saved


def _notify_accepted_card(problem: Problem | None, result: SubmissionResult) -> None:
    """判题 Accepted 时向飞书教研群/开发 open_id 推「判题结果」卡片（IP-02）。

    未配置/失败静默（writer 串行 + 记日志），不阻塞判题响应。
    """
    if result.status != "Accepted":
        return
    try:
        from app.feishu.im import notify_accepted
        run_time_ms = max(
            (c.run_time_ms for c in result.cases if c.run_time_ms is not None),
            default=None,
        )
        notify_accepted(problem.title if problem else result.problem_id, run_time_ms)
    except Exception:
        pass


def _sync_learning_record(username: str, problem: Problem | None, saved: SubmissionRecord) -> None:
    """把一次判题提交异步写入飞书学习记录表（融合面③ IP-07）。

    未配置 / 失败静默（writer 串行 + 记日志），不阻塞判题响应。
    """
    try:
        from app.feishu import bitable as _feishu_bitable
        from app.feishu import writer as _feishu_writer
        if not _feishu_bitable.client.enabled:
            return
        status = saved.status if saved.status in ("Accepted", "Wrong Answer") else "其他"
        run_time_ms = max(
            (c.run_time_ms for c in saved.result.cases if c.run_time_ms is not None),
            default=None,
        )
        record = {
            "student": username,
            "problem_id": saved.problem_id,
            "problem": problem.title if problem else saved.problem_id,
            "result": status,
            "run_time_ms": run_time_ms,
            "submitted_at": saved.submitted_at,
        }
        _feishu_writer.enqueue(_feishu_bitable.append_learning_records, [record])
    except Exception:
        pass


@app.post("/api/feishu/sync-learning")
def feishu_sync_learning(request: Request, limit: int = Query(default=50, ge=1, le=200)) -> dict:
    """把最近提交批量写入飞书学习记录表（供 /stats 手动同步 / 初始化）。"""
    try:
        from app.feishu import bitable
        records: list[dict] = []
        for rec in submission_store.list(limit=limit):
            problem = get_problem(rec.problem_id)
            status = rec.status if rec.status in ("Accepted", "Wrong Answer") else "其他"
            run_time_ms = max(
                (c.run_time_ms for c in rec.result.cases if c.run_time_ms is not None),
                default=None,
            )
            records.append({
                "student": get_current_username(request),
                "problem_id": rec.problem_id,
                "problem": problem.title if problem else rec.problem_id,
                "result": status,
                "run_time_ms": run_time_ms,
                "submitted_at": rec.submitted_at,
            })
        if not records:
            return {"ok": False, "reason": "no_submissions"}
        return bitable.append_learning_records(records)
    except PermissionError as exc:
        return {"ok": False, "reason": f"permission: {exc}"}
    except Exception as exc:
        return {"ok": False, "reason": f"error: {exc}"}


# ---------- Agent 网关 ----------


def get_current_username(request: Request) -> str:
    """解析当前请求归属的用户（用户层隔离的键）。

    优先级：
    1. 登录 session 里的 username（手机端 LoginMiddleware 登录后写入）
    2. 前端显式 header X-Username（本地开发无登录时模拟多用户）
    3. 环境变量 AGENT_DEFAULT_USER，默认 "local"
    """
    try:
        # 未挂 SessionMiddleware 的进程（本地开发）scope 里没有 "session"
        if "session" in request.scope:
            session_user = request.session.get("username")
            if session_user:
                return session_user
    except (AttributeError, KeyError):
        pass
    header_user = request.headers.get("X-Username")
    if header_user:
        return header_user
    return os.getenv("AGENT_DEFAULT_USER", "local")


@app.get("/api/agent/me")
def agent_me(request: Request) -> dict:
    """返回当前登录用户（前端用它拼产物目录，并展示"谁在生成"）。"""
    return {"username": get_current_username(request)}


@app.get("/api/agent/status")
def agent_status(request: Request) -> dict:
    return agent_manager.status(get_current_username(request))


@app.post("/api/agent/provider")
def agent_provider(request: Request, payload: AgentProviderRequest) -> dict:
    return agent_manager.configure_provider(
        get_current_username(request), payload.api_key, payload.base_url, payload.model
    )


@app.post("/api/agent/session")
def agent_session(request: Request, payload: AgentSessionRequest) -> dict:
    return agent_manager.start_generation(
        get_current_username(request), payload.prompt, payload.directory, payload.hex_id
    )


@app.post("/api/agent/session/{session_id}/message")
def agent_message(request: Request, session_id: str, payload: AgentMessageRequest) -> dict:
    """向已有会话追加一条消息（教研提需 brainstorm 追问：每轮一个问题，等老师回答）。"""
    return agent_manager.send_message(get_current_username(request), session_id, payload.text)


@app.get("/api/agent/events")
def agent_events(request: Request) -> StreamingResponse:
    return StreamingResponse(
        agent_manager.events_stream(get_current_username(request)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/agent/outputs")
def agent_outputs(request: Request) -> dict:
    return agent_manager.list_outputs(get_current_username(request))


@app.get("/api/agent/logs")
def agent_logs(
    request: Request,
    session_id: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
) -> dict:
    """读取当前用户的运行日志列表（按时间倒序），或指定 session 的日志内容。"""
    return agent_manager.list_run_logs(
        get_current_username(request), session_id=session_id, limit=limit
    )


@app.get("/api/agent/runs")
def agent_runs(request: Request) -> dict:
    """列出当前用户的历史话题（每次生成的记录，按时间倒序，合并产物文件）。"""
    return agent_manager.list_runs(get_current_username(request))


@app.post("/api/agent/runs")
def agent_run_record(request: Request, payload: RunRecordRequest) -> dict:
    """上报一次生成运行（历史话题）记录，按 hex_id upsert。"""
    return agent_manager.record_run(
        get_current_username(request),
        hex_id=payload.hex_id,
        mode=payload.mode,
        title=payload.title,
        status=payload.status,
        stage=payload.stage,
        session_id=payload.session_id,
    )


@app.get("/api/agent/runs/resume")
def agent_run_resume(request: Request, hex_id: str) -> dict:
    """恢复一条历史生成：按 hex 查 session_id，拉 serve 会话历史消息转成事件数组。

    前端点历史话题里"进行中"的记录时调用：用返回的事件重放重建 runState，
    再重新订阅 /api/agent/events 接续实时事件。
    """
    return agent_manager.resume_run(get_current_username(request), hex_id=hex_id)


@app.post("/api/agent/runs/stage")
def agent_run_stage(request: Request, payload: RunStageRequest) -> dict:
    """前端逐格上报六步状态（追问中/生成中/渲染中/待审/完成）→ 同步飞书生产任务表。"""
    return agent_manager.update_run_stage(
        get_current_username(request),
        hex_id=payload.hex_id,
        stage=payload.stage,
    )


@app.get("/api/agent/feishu/tasks")
def agent_feishu_tasks(request: Request) -> dict:
    """读取飞书生产任务表（/generate 看板数据源）。未配置时回落本地 runs。"""
    return agent_manager.list_feishu_tasks(get_current_username(request))


@app.post("/api/agent/feishu/requirements")
def agent_feishu_requirement(request: Request, payload: RequirementRequest) -> dict:
    """妙搭教研提需（IP-04）：写一条「待生产」生产任务到飞书生产任务表。"""
    try:
        from app.feishu import bitable as _feishu_bitable
        result = _feishu_bitable.add_requirement(
            title=payload.title, mode=payload.mode, detail=payload.detail,
            username=get_current_username(request), hex_id=payload.hex_id,
        )
    except Exception as exc:
        return {"ok": False, "reason": f"error: {exc}"}
    if not result.get("ok"):
        return {"ok": False, "reason": result.get("reason", "error")}
    return {"ok": True, "hex_id": result["hex_id"], "record_id": result.get("record_id")}


@app.get("/api/agent/file")
def agent_file(request: Request, path: str = Query(...)) -> FileResponse:
    """提供 agent-output/ 下的产物文件（视频 mp4 / 设计文档 md / 场景源码 py）。

    path 是相对 agent-output/ 的完整路径（如 local/<hex>/xxx.ts，与 /api/agent/outputs
    返回一致）；resolve 后必须仍在当前用户的产物目录内（防路径穿越 + 防越权读他人产物）。
    """
    username = _safe_username(get_current_username(request))
    user_base = AGENT_OUTPUT_DIR / username
    target = (AGENT_OUTPUT_DIR / path).resolve()
    if not target.is_relative_to(user_base.resolve()) or not target.is_file():
        raise HTTPException(status_code=404, detail="file not found")
    media_type = {
        "mp4": "video/mp4",
        "png": "image/png",
        "md": "text/markdown; charset=utf-8",
        "py": "text/plain; charset=utf-8",
        "ts": "text/plain; charset=utf-8",
    }.get(target.suffix.lower().lstrip("."), "application/octet-stream")
    return FileResponse(target, media_type=media_type)


def _problem_summary(problem: Problem) -> ProblemSummary:
    return ProblemSummary(
        id=problem.id,
        title=problem.title,
        difficulty=problem.difficulty,
        tags=problem.tags,
        time_limit_ms=problem.time_limit_ms,
        memory_limit_mb=problem.memory_limit_mb,
    )


def _problem_detail(problem: Problem) -> ProblemDetail:
    return ProblemDetail(
        **_problem_summary(problem).model_dump(),
        statement=problem.statement,
        input_format=problem.input_format,
        output_format=problem.output_format,
        constraints=problem.constraints,
        samples=[SampleCase(input=case.input, output=case.output) for case in problem.samples],
    )


def _acceptance_rate(accepted: int, total: int) -> float:
    if total == 0:
        return 0.0
    return round(accepted / total, 4)
