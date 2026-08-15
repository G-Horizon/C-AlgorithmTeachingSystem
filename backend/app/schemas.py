from pydantic import BaseModel, Field


class SampleCase(BaseModel):
    input: str
    output: str


class ProblemSummary(BaseModel):
    id: str
    title: str
    difficulty: str
    tags: list[str]
    time_limit_ms: int
    memory_limit_mb: int


class ProblemDetail(ProblemSummary):
    statement: str
    input_format: str
    output_format: str
    constraints: str
    samples: list[SampleCase]


class SubmissionRequest(BaseModel):
    problem_id: str = Field(..., min_length=1)
    language: str = "cpp"
    source_code: str = Field(..., min_length=1, max_length=100_000)


class CaseResult(BaseModel):
    index: int
    status: str
    hidden: bool
    input: str | None = None
    expected_output: str | None = None
    actual_output: str | None = None
    run_time_ms: int | None = None
    message: str | None = None


class SubmissionResult(BaseModel):
    submission_id: str | None = None
    submitted_at: str | None = None
    status: str
    problem_id: str
    language: str
    compile_output: str = ""
    cases: list[CaseResult] = Field(default_factory=list)
    message: str | None = None


class SubmissionRecord(BaseModel):
    id: str
    problem_id: str
    language: str
    source_code: str
    status: str
    passed_cases: int
    total_cases: int
    submitted_at: str
    result: SubmissionResult


class StatusCount(BaseModel):
    status: str
    count: int


class ProblemSubmissionStats(BaseModel):
    problem_id: str
    title: str
    difficulty: str
    total_submissions: int
    accepted_submissions: int
    acceptance_rate: float
    last_submitted_at: str | None = None
    last_accepted_at: str | None = None


# ---------- Agent 网关 ----------


class AgentProviderRequest(BaseModel):
    """前端「模型设置」提交的 Anthropic 凭据与可选参数。apiKey 为空时回落到环境变量。"""

    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None


class AgentSessionRequest(BaseModel):
    """发起一次真实 agent 生成。prompt 为发给 opencode 的完整指令。"""

    prompt: str = Field(..., min_length=10)
    directory: str | None = None
    hex_id: str | None = None
    status_counts: list[StatusCount] = Field(default_factory=list)


class AgentMessageRequest(BaseModel):
    """向已有会话追加一条用户消息（教研提需 brainstorm 追问的后续轮）。"""

    text: str = Field(..., min_length=1, max_length=20000)


class RunRecordRequest(BaseModel):
    """一次生成运行（历史话题）的记录上报：按 hex_id upsert。"""

    hex_id: str = Field(..., min_length=8, max_length=64)
    mode: str = Field(..., pattern="^(elicit|solve|video)$")
    title: str = Field(..., min_length=1, max_length=60)
    status: str = Field(..., pattern="^(generating|done|error)$")
    stage: str | None = Field(default=None, description="细粒度状态（追问中/生成中/渲染中/待审/完成），可选")
    session_id: str | None = Field(default=None, description="对应 opencode 会话 ID（恢复进度用），可选")


class RunStageRequest(BaseModel):
    """前端逐格上报六步状态：按 hex_id 更新 stage 并同步飞书生产任务表。"""

    hex_id: str = Field(..., min_length=8, max_length=64)
    stage: str = Field(..., min_length=1, max_length=20)


class RequirementRequest(BaseModel):
    """妙搭教研提需（IP-04）→ 生产任务表「待生产」行。"""

    title: str = Field(..., min_length=1, max_length=60)
    mode: str = Field(..., pattern="^(elicit|solve|video)$")
    detail: str = Field(..., min_length=1, max_length=2000)
    hex_id: str | None = Field(default=None, description="可选，重复提交同一需求时传")


class SubmissionStatsSummary(BaseModel):
    total_submissions: int
    accepted_submissions: int
    acceptance_rate: float
    active_problems: int
    latest_submitted_at: str | None = None
    problems: list[ProblemSubmissionStats]


class JudgeInfo(BaseModel):
    name: str
    display_name: str
    isolation: str
    languages: list[str]
    supports_hidden_tests: bool
    notes: list[str] = Field(default_factory=list)
