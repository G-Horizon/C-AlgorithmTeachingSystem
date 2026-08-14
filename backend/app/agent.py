"""OpenCode Agent 网关：按用户托管 serve 进程 + 会话/事件代理。

FastAPI 后端把每个用户的 `opencode serve` 作为独立子进程托管（每用户独立端口、
独立 XDG_DATA_HOME → 独立会话存储与 API key），对外暴露一组 /api/agent/* 端点，
让前端通过现有 API_BASE_URL + CORS 架构发起"真实 agent 生成"——agent 在项目根
运行，自动发现并调用 .claude/skills/algorithm-interactive-builder/ 按五步流程
产出互动 spec，事件通过 SSE 实时转发给前端。

隔离分两层：
1. 用户层：不同登录用户各有一个 serve 进程，独立产物目录 agent-output/<user>/，
   独立运行日志 agent-runs/<user>/，会话/事件天然隔离。
2. 会话层：同一用户每次生成一个 agent-output/<user>/<hex>/ 专属目录。
"""

import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import time
from pathlib import Path

import httpx
from fastapi import HTTPException

# backend/app/agent.py -> backend -> 项目根
PROJECT_ROOT = Path(__file__).resolve().parents[2]
AGENT_OUTPUT_DIR = PROJECT_ROOT / "frontend" / "src" / "agent-output"
SERVE_LOG_PATH = PROJECT_ROOT / "backend" / ".opencode-serve.log"
OPENCODE_CONFIG_PATH = PROJECT_ROOT / "opencode.json"
AGENT_RUN_LOG_DIR = PROJECT_ROOT / "backend" / "agent-runs"
OPENCODE_DATA_ROOT = PROJECT_ROOT / "backend" / ".opencode-data"
PORTS_PATH = PROJECT_ROOT / "backend" / ".opencode-ports.json"

DEFAULT_MODEL = os.getenv("OPENCODE_DEFAULT_MODEL", "anthropic/claude-sonnet-4-5")

# opencode go（OpenAI 兼容端点 /v1/chat/completions）默认调试配置：
# 表单 / 环境变量都留空时回落使用，serve 启动即用这套。baseURL 是 AI SDK 要求的根地址
# （SDK 自己拼 /chat/completions），用户粘贴的完整端点会自动截断。
# ⚠️ API Key 不写在这里（避免随仓库泄露），从环境变量 / 项目 .env.local 读取。
DEFAULT_GO_PROVIDER = "opencodego"
DEFAULT_GO_BASE_URL = "https://opencode.ai/zen/go/v1"
DEFAULT_GO_MODEL = "opencodego/deepseek-v4-flash"
# opencode.json 里 options.apiKey 用这个占位，serve 启动时从 OPENCODE_GO_KEY 环境变量解析。
OPENCODE_GO_KEY_ENV = "OPENCODE_GO_KEY"


def _resolve_go_key() -> str:
    """读取 opencode go 的 API Key：环境变量 > 项目 .env.local > ANTHROPIC_API_KEY 兜底。
    仅存于本机（.env.local 被 gitignore），不进入任何被 git 跟踪的文件。"""
    return (
        os.getenv(OPENCODE_GO_KEY_ENV, "")
        or _env_local_value(OPENCODE_GO_KEY_ENV)
        or _env_local_value("ANTHROPIC_API_KEY")
        or os.getenv("ANTHROPIC_API_KEY", "")
    )

_AUTH_USERNAME = "opencode"

# 消息 ID → role 映射（用于日志里区分 user 回显与 assistant 输出）
_LOG_ROLES: dict[str, str] = {}


def _safe_username(username: str) -> str:
    """清洗用户名，防止路径穿越 / 非法目录字符。"""
    cleaned = re.sub(r"[^\w\-.]", "_", username).strip("._")
    return cleaned or "local"


# ---------- 生成会话日志 ----------

def _log_run(username: str, session_id: str | None, message: str) -> None:
    """把一次生成的关键事件追加到 backend/agent-runs/<user>/<session_id>.log。

    用于排查"生成到一半熄火"：记录会话创建、阶段标记、工具调用、错误、SSE 断开。
    日志按用户 + 会话双层隔离，每个用户一个目录，每次生成一个文件。
    """
    try:
        user_dir = AGENT_RUN_LOG_DIR / _safe_username(username)
        user_dir.mkdir(parents=True, exist_ok=True)
        if not session_id:
            # 会话未创建时的用户级兜底日志
            log_path = user_dir / "_pending.log"
        else:
            safe = session_id.replace("/", "_")
            log_path = user_dir / f"{safe}.log"
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        with open(log_path, "a", encoding="utf-8") as fh:
            fh.write(f"[{stamp}] {message}\n")
    except Exception:
        # 日志失败不阻塞主流程
        pass


def _env_local_value(name: str) -> str | None:
    """读取项目根 .env.local 里的配置项（不依赖进程环境变量是否已被覆盖）。

    uvicorn 的 `--env-file` 用 setdefault 语义加载：若该变量已存在于进程环境
    （例如本机被 cc-switch 全局设置 ANTHROPIC_BASE_URL=http://127.0.0.1:15721），
    则以环境变量为准，.env.local 的值会被跳过。这里显式读文件作为可靠回落。
    """
    path = PROJECT_ROOT / ".env.local"
    if not path.is_file():
        return None
    try:
        for line in path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            k, _, v = stripped.partition("=")
            if k.strip() == name:
                return v.strip().strip("'\"") or None
    except Exception:
        return None
    return None


def _normalize_openai_base_url(url: str) -> str:
    """AI SDK 的 openai-compatible baseURL 要根地址（/v1），SDK 自己拼 /chat/completions。
    用户粘贴 `https://.../v1/chat/completions` 时截断成 `https://.../v1`。"""
    url = (url or "").strip().rstrip("/")
    if url.endswith("/chat/completions"):
        return url[: -len("/chat/completions")]
    return url


def _is_openai_compatible_url(url: str) -> bool:
    """判断一个 baseURL 是 OpenAI 兼容端点（/v1/chat/completions）而非 Anthropic 格式。"""
    return "/chat/completions" in (url or "") or (url or "").rstrip("/").endswith("/v1")


def _merge_provider_config(model: str, base_url: str) -> None:
    """把 provider 配置合并进项目根 opencode.json。

    opencode 的配置只在 serve 启动时加载（运行时 PATCH /config 不生效），
    所以 baseURL / model / 模型注册必须写进启动配置。项目根 opencode.json 是
    全局共享的（实测所有 serve 都会加载它），符合"API key 全局共享"的决策。
    保留已有的 $schema 与 skills.paths，不破坏其它字段。

    两种 provider：
    - Anthropic 格式（默认）：写 provider.anthropic，key 走运行时 /auth/anthropic，不落盘。
    - OpenAI 兼容端点（opencode go 等）：写 provider.opencodego（@ai-sdk/openai-compatible），
      options.apiKey 用 {env:OPENCODE_GO_KEY} 占位（serve 启动时从环境变量注入），
      baseURL 自动截断 /chat/completions，保证真实 key 不进任何被 git 跟踪的文件。
    """
    cfg: dict = {}
    if OPENCODE_CONFIG_PATH.exists():
        try:
            parsed = json.loads(OPENCODE_CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(parsed, dict):
                cfg = parsed
        except Exception:
            cfg = {}

    provider = cfg.get("provider")
    if not isinstance(provider, dict):
        provider = {}
    model_short = model.split("/")[-1]
    normalized = _normalize_openai_base_url(base_url)

    if _is_openai_compatible_url(base_url):
        entry = provider.get(DEFAULT_GO_PROVIDER)
        if not isinstance(entry, dict):
            entry = {}
        options = entry.get("options")
        if not isinstance(options, dict):
            options = {}
        options["baseURL"] = normalized
        # key 不落盘：写 {env:OPENCODE_GO_KEY} 占位，serve 启动时从 OPENCODE_GO_KEY
        # 环境变量解析（该变量由 _spawn 从 .env.local 注入），避免 API key 进 git。
        options["apiKey"] = f"{{env:{OPENCODE_GO_KEY_ENV}}}"
        models = entry.get("models")
        if not isinstance(models, dict):
            models = {}
        # 注册所选模型：保留 tool_call 标记（opencode 需要显式开启工具调用）。
        models[model_short] = {"name": model_short, "tool_call": True}
        entry["npm"] = "@ai-sdk/openai-compatible"
        entry["name"] = "OpenCode Go"
        entry["options"] = options
        entry["models"] = models
        provider[DEFAULT_GO_PROVIDER] = entry
    else:
        anthropic = provider.get("anthropic")
        if not isinstance(anthropic, dict):
            anthropic = {}
        options = anthropic.get("options")
        if not isinstance(options, dict):
            options = {}
        if normalized:
            options["baseURL"] = normalized
        else:
            options.pop("baseURL", None)
        models = anthropic.get("models")
        if not isinstance(models, dict):
            models = {}
        # 注册所选模型：tool_call 必须为 true，否则 agent 无法用工具调用。
        models[model_short] = {"name": model_short, "tool_call": True}
        anthropic["options"] = options
        anthropic["models"] = models
        provider["anthropic"] = anthropic

    cfg["provider"] = provider
    cfg["model"] = model
    OPENCODE_CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def _resolve_opencode_binary() -> str:
    """定位 opencode 可执行文件。

    Python 的 subprocess 用 CreateProcess，不会走 cmd 的 PATHEXT（.cmd/.ps1 shim），
    所以先查 npm 全局安装的真实 .exe；找不到再回落 PATH 里的裸命令。
    """
    from pathlib import Path as _P

    npm_global = _P(os.environ.get("APPDATA", "")) / "npm"
    candidates = [
        npm_global / "node_modules" / "opencode-ai" / "bin" / "opencode.exe",
        npm_global / "node_modules" / "opencode-ai" / "node_modules" / "opencode-windows-x64" / "bin" / "opencode.exe",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate)
    on_path = shutil.which("opencode")
    if on_path:
        return on_path
    raise RuntimeError(
        "未找到 opencode 可执行文件。请先运行 `npm i -g opencode-ai` 安装。"
    )


class AgentManager:
    """一个用户一个实例：托管该用户的 opencode serve 子进程并代理其 HTTP/SSE 接口。

    用户层隔离的关键：
    - 独立端口（由 UserAgentRegistry 分配并持久化）
    - 独立 XDG_DATA_HOME（serve 启动时注入）→ 独立会话 db + 独立 auth.json
    - 独立产物目录 agent-output/<username>/、独立运行日志 agent-runs/<username>/
    """

    def __init__(self, username: str, port: int) -> None:
        self.username = _safe_username(username)
        self.host = "127.0.0.1"
        self.port = port
        self.base_url = f"http://{self.host}:{self.port}"
        self.data_home = str(OPENCODE_DATA_ROOT / self.username)
        self.password = self._load_or_create_password()
        self._process: subprocess.Popen | None = None
        self._ready = False
        # 最近一次 spawn 时注入的 go key（用于检测 key 变化需重启 serve；与 opencode.json 的占位区分）。
        self._launched_go_key: str = ""

    def _load_or_create_password(self) -> str:
        """serve 密码按用户持久化到 backend/.opencode-<user>.password。"""
        env_pw = os.getenv("OPENCODE_SERVER_PASSWORD")
        if env_pw:
            return env_pw
        password_file = PROJECT_ROOT / "backend" / f".opencode-{self.username}.password"
        if password_file.is_file():
            stored = password_file.read_text(encoding="utf-8").strip()
            if stored:
                return stored
        pw = secrets.token_hex(16)
        try:
            password_file.write_text(pw, encoding="utf-8")
        except Exception:
            pass
        return pw

    # ---------- 进程托管 ----------

    def _auth(self) -> httpx.BasicAuth:
        return httpx.BasicAuth(_AUTH_USERNAME, self.password)

    def _is_healthy(self) -> bool:
        try:
            # trust_env=False：禁止 httpx 读取代理/重定向环境变量（如本机 cc-switch 注入的
            # ANTHROPIC_BASE_URL），否则连 localhost serve 的请求会被误路由到代理端口。
            resp = httpx.get(f"{self.base_url}/global/health", auth=self._auth(), timeout=2.0, trust_env=False)
            return resp.status_code == 200
        except Exception:
            return False

    def _base_url_reachable(self, url: str) -> bool:
        """探测一个 Base URL 是否可达：收到任意 HTTP 响应即视为可达，仅网络错误判不可达。

        只在 baseURL 覆盖值与现有配置不同时调用（正常点击生成不会触发网络探测）。
        4xx/5xx（如 deepseek 的 401）也视为可达，因为服务在、只是需要鉴权。
        """
        try:
            httpx.get(url, timeout=5.0, trust_env=False, headers={"User-Agent": "opencode-gateway-probe"})
            return True
        except Exception:
            return False

    def _kill_port_owner(self) -> None:
        """杀掉占用 self.port 的进程（可能是后端重启后遗留的孤儿 serve）。

        每个用户独立端口，这里只杀自己端口上的进程，不会误伤其他用户。
        """
        import platform

        try:
            if platform.system() == "Windows":
                out = subprocess.run(
                    ["netstat", "-ano"], capture_output=True, text=True, timeout=5
                ).stdout
                lines = out.splitlines()
            else:
                out = subprocess.run(
                    ["ss", "-ltnp"], capture_output=True, text=True, timeout=5
                ).stdout
                lines = out.splitlines()
        except Exception:
            return
        for line in lines:
            if f"{self.host}:{self.port}" not in line:
                continue
            if "LISTENING" not in line and "LISTEN" not in line.upper():
                continue
            # 取最后一个字段（Windows 上为 PID）
            parts = [p for p in line.split() if p.isdigit()]
            if not parts:
                continue
            pid = parts[-1]
            try:
                subprocess.run(["taskkill", "/F", "/PID", pid], capture_output=True, timeout=5)
            except Exception:
                continue

    def ensure_ready(self) -> None:
        """确保该用户的 opencode serve 在运行且健康；不在则回收端口、spawn 并等待就绪。"""
        if self._is_healthy():
            self._ready = True
            return
        if self._ready:
            self._ready = False
        self._kill_port_owner()
        self._spawn()
        deadline = time.time() + 30
        while time.time() < deadline:
            if self._is_healthy():
                self._ready = True
                return
            time.sleep(0.5)
        raise HTTPException(
            status_code=503,
            detail="opencode serve 启动失败。请先运行 `npm i -g opencode-ai` 确认 opencode 可用，"
            "并检查 backend/.opencode-serve.log。",
        )

    def _spawn(self) -> None:
        if self._process is not None and self._process.poll() is None:
            return  # 已在运行
        binary = _resolve_opencode_binary()
        log_handle = open(SERVE_LOG_PATH, "a", encoding="utf-8")
        env = dict(os.environ)
        env["OPENCODE_SERVER_PASSWORD"] = self.password
        # opencode.json 里 options.apiKey 是 {env:OPENCODE_GO_KEY} 占位，
        # 启动时把本机 key（.env.local）注入 serve 环境，让它能解析出真实凭据。
        go_key = _resolve_go_key()
        if go_key:
            env[OPENCODE_GO_KEY_ENV] = go_key
        # 关键：独立数据目录 → 独立会话存储（opencode.db）与 API key（auth.json）
        env["XDG_DATA_HOME"] = self.data_home
        self._launched_go_key = go_key
        self._process = subprocess.Popen(
            [binary, "serve", "--port", str(self.port), "--hostname", self.host],
            cwd=str(PROJECT_ROOT),
            env=env,
            stdout=log_handle,
            stderr=subprocess.STDOUT,
        )

    def _restart(self) -> None:
        """终止该用户的 serve 并清空就绪状态，使下次 ensure_ready 以新配置重新拉起。"""
        if self._process is not None:
            try:
                self._process.terminate()
            except Exception:
                pass
            self._process = None
        self._ready = False
        self._kill_port_owner()

    def status(self) -> dict:
        healthy = self._is_healthy()
        return {"ready": healthy, "port": self.port, "host": self.host, "username": self.username}

    def _current_provider_config(self) -> dict:
        """读取 opencode.json 里当前生效的 model / baseURL / apiKey（用于判断是否需重启）。

        opencodego（OpenAI 兼容）优先，其次 anthropic。
        """
        try:
            parsed = json.loads(OPENCODE_CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
        provider = parsed.get("provider", {})
        for pid in (DEFAULT_GO_PROVIDER, "anthropic"):
            entry = provider.get(pid)
            if isinstance(entry, dict):
                options = entry.get("options") or {}
                return {
                    "model": parsed.get("model"),
                    "baseURL": options.get("baseURL"),
                    "apiKey": options.get("apiKey"),
                    "provider": pid,
                }
        return {}

    # ---------- provider 配置 ----------

    def configure_provider(self, api_key: str | None, base_url: str | None, model: str | None) -> dict:
        """配置模型凭据 + 可选 baseURL/模型，并让该用户的 serve 生效。

        支持两种端点：Anthropic 格式（默认，key 走运行时 /auth/anthropic）与
        OpenAI 兼容（opencode go，key 写进 opencode.json options.apiKey）。
        表单 / 环境变量都留空时回落 DEFAULT_GO_*（opencode go 调试配置）。

        流程：key 校验 → 把 baseURL/model/模型注册写进项目根 opencode.json（全局共享）
        → 重启该用户 serve 加载新配置 → Anthropic 端点再通过 /auth 写入运行时凭据
        （写进该用户独立的 XDG_DATA_HOME/auth.json）。

        幂等优化：若 opencode.json 里已配置相同的 baseURL/model/key，且 serve 已在跑，
        则跳过重启，避免每次点击生成都白等 ~5s 的 serve 重启。
        """
        key = (
            (api_key or "").strip()
            or _env_local_value("ANTHROPIC_API_KEY")
            or os.getenv("ANTHROPIC_API_KEY", "")
            or _resolve_go_key()
        )
        if not key:
            raise HTTPException(
                status_code=400,
                detail="未配置模型 API Key（请在「设置」页填写，或设置环境变量 OPENCODE_GO_KEY / ANTHROPIC_API_KEY）。",
            )
        # baseURL 回落顺序：表单 > 项目 .env.local > opencode go 默认。
        # 不读系统环境变量 ANTHROPIC_BASE_URL：本机被 cc-switch 全局代理污染成
        # 127.0.0.1:15721，会覆盖掉 go 默认并把请求带偏到错误端点。想换地址走表单/设置页。
        resolved_url = (
            (base_url or "").strip()
            or _env_local_value("ANTHROPIC_BASE_URL")
            or DEFAULT_GO_BASE_URL
        )
        resolved_model = (
            (model or "").strip()
            or _env_local_value("OPENCODE_DEFAULT_MODEL")
            or DEFAULT_GO_MODEL
        )
        resolved_is_openai = _is_openai_compatible_url(resolved_url)
        if resolved_is_openai:
            resolved_url = _normalize_openai_base_url(resolved_url)
        # opencode 的 config model 字段必须是 "provider/model" 全名；裸模型名（如
        # deepseek-v4-flash）会被当作 providerID 解析、id 为空，导致会话卡在 0 token
        # 且不输出任何事件。这里把裸名补上 provider 前缀，保证模型可解析。
        if "/" not in resolved_model:
            resolved_model = f"{DEFAULT_GO_PROVIDER}/{resolved_model}" if resolved_is_openai else f"anthropic/{resolved_model}"

        current = self._current_provider_config()
        # 前端本地存储里可能存着过期/错误的 Base URL（比如无法访问的中转地址）。
        # 覆盖地址若不可达则直接拒绝，保留现有已知可用的配置，避免点一次生成就把
        # 可用配置改坏（此前表现为会话 0 token、静默无输出）。
        base_url_override = (base_url or "").strip()
        if (
            base_url_override
            and base_url_override != current.get("baseURL")
            and not self._base_url_reachable(_normalize_openai_base_url(base_url_override))
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"指定的 Base URL 无法访问（{base_url_override}），已保留现有配置。"
                    "请在「模型设置」清空 Base URL（将回退到默认配置），或填写正确的地址。"
                ),
            )
        config_changed = current.get("model") != resolved_model or current.get("baseURL") != resolved_url
        # opencode go 的 key 靠 serve 启动时注入的 OPENCODE_GO_KEY 环境变量（opencode.json 里是
        # {env:...} 占位，不含真实值），key 变化必须重启 serve 才能生效。
        if resolved_is_openai and self._launched_go_key != key:
            config_changed = True
        if config_changed:
            _merge_provider_config(resolved_model, resolved_url)
            self._restart()
        self.ensure_ready()

        if resolved_is_openai:
            # openai-compatible：key 已通过 serve 启动环境注入，无需运行时 auth
            pass
        else:
            auth_resp = httpx.put(
                f"{self.base_url}/auth/anthropic",
                auth=self._auth(),
                json={"type": "api", "key": key},
                timeout=10,
                trust_env=False,
            )
            auth_resp.raise_for_status()
        return {"ok": True, "model": resolved_model, "baseUrlConfigured": bool(resolved_url), "username": self.username}

    # ---------- 生成会话 ----------

    def start_generation(self, prompt: str, directory: str | None = None, hex_id: str | None = None) -> dict:
        """创建该用户的 opencode 会话并以异步方式发送 prompt，立即返回会话 ID。

        隔离策略（两层）：
        - 用户层：产物写在 agent-output/<username>/ 下
        - 会话层：每次生成一个专属 agent-output/<username>/<hex>/ 隔离目录
        hex_id 由前端预生成并拼进 prompt；后端用它建目录。生成结束后由
        list_outputs 校验产物路径（只认该用户 hex 目录内）。
        """
        self.ensure_ready()
        # hex 目录名用"前 8 位时间戳 + 后 8 位随机"，保证 list_outputs 的 hex 倒序 = 新生成优先
        # （与前端 generateHexId 一致；纯随机 hex 无时序，排序会乱）
        hexid = hex_id or (f"{int(time.time() * 1000):08x}" + secrets.token_hex(4))
        user_out_dir = AGENT_OUTPUT_DIR / self.username
        user_out_dir.mkdir(parents=True, exist_ok=True)
        iso_dir = user_out_dir / hexid
        iso_dir.mkdir(parents=True, exist_ok=True)
        _log_run(self.username, None, f"分配隔离目录 {hexid}")
        session_resp = httpx.post(
            f"{self.base_url}/session",
            auth=self._auth(),
            json={"title": "agent-generate"},
            timeout=10,
            trust_env=False,
        )
        session_resp.raise_for_status()
        session_id = session_resp.json().get("id")
        if not session_id:
            raise HTTPException(status_code=502, detail="opencode 创建会话失败。")
        _log_run(self.username, session_id, f"会话创建 hex={hexid} prompt开头={prompt[:120]!r}")
        body = {"parts": [{"type": "text", "text": prompt}]}
        prompt_resp = httpx.post(
            f"{self.base_url}/session/{session_id}/prompt_async",
            auth=self._auth(),
            json=body,
            timeout=15,
            trust_env=False,
        )
        prompt_resp.raise_for_status()
        _log_run(self.username, session_id, "prompt_async 已提交")
        return {
            "session_id": session_id,
            "hex_id": hexid,
            "username": self.username,
            "output_dir": f"frontend/src/agent-output/{self.username}/{hexid}",
        }

    def send_message(self, session_id: str, text: str) -> dict:
        """向已有会话追加一条用户消息（追问轮次复用同一会话）。

        教研提需的 brainstorm 追问：每轮 = 一次 prompt_async（问一个问题等老师回答），
        SSE 事件流（/api/agent/events）保持同一连接跨轮透传，不重建会话。
        """
        self.ensure_ready()
        body = {"parts": [{"type": "text", "text": text}]}
        resp = httpx.post(
            f"{self.base_url}/session/{session_id}/prompt_async",
            auth=self._auth(),
            json=body,
            timeout=15,
            trust_env=False,
        )
        resp.raise_for_status()
        _log_run(self.username, session_id, f"追加消息: {str(text)[:120]!r}")
        return {"ok": True, "session_id": session_id}

    # ---------- 事件转发 ----------

    def events_stream(self):
        """代理该用户 serve 的实例级 SSE 事件流，逐字节透传（供 StreamingResponse 消费）。

        由于每个用户连的是自己的 serve，事件天然按用户隔离——不同用户订阅的是
        不同端口上的 /event，互不可见。

        opencode /event 用标准的 `data: {...}\\n\\n` 分隔帧。空行是 SSE 的事件边界，
        必须原样透传（不能用 iter_lines 二次拆行，块边界可能吞掉空行），否则浏览器
        EventSource 不会按事件 dispatch。

        同时把关键事件（阶段标记 / 工具调用 / bash 命令 / 完成 / 错误 / 断开）写入
        backend/agent-runs/<username>/<session_id>.log，方便排查"生成到一半熄火"。
        """
        self.ensure_ready()
        buf = b""
        try:
            # trust_env=False：连本地 serve 不经过代理/重定向环境变量（见 _is_healthy）
            with httpx.stream("GET", f"{self.base_url}/event", auth=self._auth(), timeout=None, trust_env=False) as resp:
                for chunk in resp.iter_bytes():
                    # 逐字节透传：先 yield 保证不丢
                    yield chunk
                    # 同时缓冲解析，记录关键事件到日志（不改变输出）
                    buf += chunk
                    while b"\n\n" in buf:
                        frame, buf = buf.split(b"\n\n", 1)
                        line = frame.split(b"\n")[0].strip()
                        if line.startswith(b"data: "):
                            self._log_event_payload(line[6:])
        except Exception as exc:
            _log_run(self.username, None, f"SSE 连接中断：{type(exc).__name__}: {str(exc)[:200]}")
            raise

    def _log_event_payload(self, raw: bytes) -> None:
        """解析一条 SSE data JSON，把关键事件写入该用户运行日志。"""
        try:
            event = json.loads(raw.decode("utf-8", errors="replace"))
        except Exception:
            return
        etype = event.get("type", "")
        props = event.get("properties", {}) or {}
        session_id = props.get("sessionID") or props.get("session_id")
        if etype == "message.updated":
            info = props.get("info", {}) or {}
            mid = info.get("id")
            role = info.get("role")
            if mid and role:
                # 记录消息归属，过滤 user 回显的假标记
                _LOG_ROLES[mid] = role
            if role == "assistant" and info.get("error"):
                _log_run(self.username, session_id, f"assistant 错误: {json.dumps(info['error'], ensure_ascii=False)[:200]}")
        elif etype == "message.part.updated":
            part = props.get("part", {}) or {}
            ptype = part.get("type")
            if ptype == "tool":
                tool = part.get("tool", "")
                st = part.get("state", {}) or {}
                status = st.get("status", "")
                if tool == "bash" and status in ("running", "completed", "error"):
                    cmd = (st.get("input", {}) or {}).get("command", "")
                    _log_run(self.username, session_id, f"bash {status}: {str(cmd)[:100]!r}")
                elif status in ("completed", "error"):
                    _log_run(self.username, session_id, f"tool {tool} {status}")
            elif ptype == "text" and part.get("text"):
                # 只记 assistant 的可见文本（user 回显含阶段序列字面量，不是真标记）
                if _LOG_ROLES.get(part.get("messageID")) == "assistant":
                    text = part["text"]
                    if "〔" in text:
                        _log_run(self.username, session_id, f"assistant 阶段标记: {text[:120]!r}")
        elif etype == "session.error":
            _log_run(self.username, session_id, f"session.error: {json.dumps(props.get('error'), ensure_ascii=False)[:200]}")
        elif etype == "session.idle":
            _log_run(self.username, session_id, "session.idle（生成结束）")

    # ---------- 产物读取 ----------

    def list_outputs(self) -> dict:
        """列出该用户的产物：agent-output/<username>/<hex>/ 下的 .ts spec 与视频产物（.py/.md/.mp4/.png）。

        隔离目录产物排前面；跳过 partial_movie_files 的渲染碎片与 __pycache__，
        保留 480p15 成片 mp4（位于 <hex>/media/videos/<scene>/480p15/ 下）。
        """
        user_dir = AGENT_OUTPUT_DIR / self.username
        user_dir.mkdir(parents=True, exist_ok=True)
        self._fix_isolated_imports()  # 只动 rglob("*.ts") 的相对导入，不碰 .py/.md
        spec_suffix = ".ts"
        video_suffixes = {".py", ".md", ".mp4", ".png"}
        skip_parts = ("__pycache__", "partial_movie_files")
        files: list[str] = []
        for p in user_dir.rglob("*"):
            if not p.is_file() or p.suffix.lower() == ".pyc":
                continue
            rel = p.relative_to(AGENT_OUTPUT_DIR).as_posix()
            parts = rel.split("/")
            if any(sk in parts for sk in skip_parts):
                continue
            suffix = p.suffix.lower()
            if suffix == spec_suffix or suffix in video_suffixes:
                files.append(rel)

        def sort_key(f: str) -> tuple:
            # <user>/<hex>/...：目录名（第 2 段）hex 倒序，新生成的靠前
            parts = f.split("/")
            if len(parts) >= 3:
                hex_dir = parts[1]
                hex_val = -int(hex_dir, 16) if re.fullmatch(r"[0-9a-f]{16}", hex_dir) else 0
                return (0, hex_val, f)
            if len(parts) == 2:
                # <user>/<name>.ts（用户目录平铺）
                return (1, 0, parts[-1])
            return (2, 0, f)

        files.sort(key=sort_key)
        return {"dir": str(AGENT_OUTPUT_DIR), "username": self.username, "files": files}

    # ---------- 运行记录（历史话题，Cherry Studio 的 topic 概念） ----------

    def _runs_index_path(self) -> Path:
        return AGENT_RUN_LOG_DIR / self.username / "runs.json"

    def _load_runs(self) -> list[dict]:
        path = self._runs_index_path()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
        except (OSError, ValueError):
            pass
        return []

    def _save_runs(self, runs: list[dict]) -> None:
        path = self._runs_index_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(runs, ensure_ascii=False, indent=2), encoding="utf-8")

    def record_run(self, hex_id: str, mode: str, title: str, status: str) -> dict:
        """按 hex 目录 upsert 一条运行记录（mode/title/status 由前端在完成时上报）。"""
        runs = self._load_runs()
        now = int(time.time() * 1000)
        existing = next((r for r in runs if r.get("hex_id") == hex_id), None)
        if existing:
            existing.update({"mode": mode, "title": title, "status": status})
            if not existing.get("created_at"):
                existing["created_at"] = now
        else:
            runs.append({"hex_id": hex_id, "mode": mode, "title": title, "status": status, "created_at": now})
        self._save_runs(runs)
        return {"ok": True, "hex_id": hex_id}

    def list_runs(self) -> dict:
        """列出该用户的历史话题：索引按 created_at 倒序，合并每个 hex 目录下的产物文件。"""
        runs = self._load_runs()
        outputs = self.list_outputs().get("files", [])
        # hex 目录名（第 3 段）→ 该目录下的产物
        files_by_dir: dict[str, list[str]] = {}
        for f in outputs:
            parts = f.split("/")
            if len(parts) >= 3:
                files_by_dir.setdefault(parts[-2], []).append(f)
        result = []
        for r in runs:
            hex_id = r.get("hex_id", "")
            result.append(
                {
                    "hex_id": hex_id,
                    "mode": r.get("mode", "elicit"),
                    "title": r.get("title", "未命名课时"),
                    "status": r.get("status", "done"),
                    "created_at": r.get("created_at", 0),
                    "files": sorted(files_by_dir.get(hex_id, [])),
                }
            )
        result.sort(key=lambda r: r["created_at"], reverse=True)
        return {"runs": result}

    def _fix_isolated_imports(self) -> None:
        """修正该用户隔离子目录产物的相对导入路径。

        agent 参照平铺目录写法用 `from "../interactionSpec"`，但产物在
        agent-output/<username>/<hex>/ 子目录下，需要向上多级才能到 frontend/src/。
        这里按实际目录深度动态修正，避免 tsc 报错 / 前端加载失败。
        """
        user_dir = AGENT_OUTPUT_DIR / self.username
        if not user_dir.is_dir():
            return
        for p in user_dir.rglob("*.ts"):
            if p.parent == user_dir:
                continue  # 用户目录平铺产物不动
            try:
                content = p.read_text(encoding="utf-8")
            except Exception:
                continue
            # 深度 = 相对 agent-output 的路径段数 - 1（<user>/<hex>/x.ts → 2 段目录）
            depth = len(p.relative_to(AGENT_OUTPUT_DIR).parts) - 1
            prefix = "../" * (depth + 1)  # <user>/<hex>/ → ../../../，向上三级到 frontend/src
            fixed = re.sub(
                r'from "((?:\.\./)+)interactionSpec"',
                f'from "{prefix}interactionSpec"',
                content,
            )
            fixed = re.sub(
                r'from "((?:\.\./)+)bubbleSortShared"',
                f'from "{prefix}bubbleSortShared"',
                fixed,
            )
            if fixed != content:
                try:
                    p.write_text(fixed, encoding="utf-8")
                    _log_run(self.username, None, f"修正导入路径 {p.relative_to(AGENT_OUTPUT_DIR).as_posix()}")
                except Exception:
                    pass

    # ---------- 运行日志读取 ----------

    def list_run_logs(self, session_id: str | None = None, limit: int = 20) -> dict:
        """返回该用户的运行日志：不传 session 则列最近 N 个会话日志；传则返回该会话全文。"""
        user_dir = AGENT_RUN_LOG_DIR / self.username
        user_dir.mkdir(parents=True, exist_ok=True)
        if session_id:
            safe = session_id.replace("/", "_")
            path = user_dir / f"{safe}.log"
            if not path.is_file():
                return {"session_id": session_id, "username": self.username, "entries": [], "exists": False}
            return {
                "session_id": session_id,
                "username": self.username,
                "entries": path.read_text(encoding="utf-8", errors="replace").splitlines(),
                "exists": True,
            }
        # 列表：按修改时间倒序
        files = sorted(user_dir.glob("ses_*.log"), key=lambda p: p.stat().st_mtime, reverse=True)
        items = []
        for f in files[:limit]:
            lines = f.read_text(encoding="utf-8", errors="replace").splitlines()
            # 摘要：文件名、行数、最后一行时间、是否结束
            finished = any("session.idle" in line or "session.error" in line for line in lines)
            started = lines[0] if lines else ""
            items.append({
                "session_id": f.stem,
                "lines": len(lines),
                "finished": finished,
                "first": started,
                "last": lines[-1] if lines else "",
            })
        return {"logs": items, "count": len(items), "username": self.username}


class UserAgentRegistry:
    """按用户名管理独立的 AgentManager（每用户一个 opencode serve 进程）。

    端口分配持久化到 backend/.opencode-ports.json：{username: port}，重启后复用，
    避免 serve 密码/数据目录与新端口错位。
    """

    def __init__(self) -> None:
        self._managers: dict[str, AgentManager] = {}
        self._ports: dict[str, int] = self._load_ports()

    def _load_ports(self) -> dict[str, int]:
        if PORTS_PATH.is_file():
            try:
                data = json.loads(PORTS_PATH.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    return {str(k): int(v) for k, v in data.items() if isinstance(v, int)}
            except Exception:
                pass
        return {}

    def _save_ports(self) -> None:
        try:
            PORTS_PATH.write_text(json.dumps(self._ports, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass

    def _allocate_port(self, username: str) -> int:
        """为首次出现的用户分配一个空闲端口并持久化。"""
        if username in self._ports:
            return self._ports[username]
        used = set(self._ports.values())
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        while port in used:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(("127.0.0.1", 0))
                port = s.getsockname()[1]
        self._ports[username] = port
        self._save_ports()
        return port

    def get(self, username: str) -> AgentManager:
        safe = _safe_username(username)
        if safe not in self._managers:
            self._managers[safe] = AgentManager(safe, self._allocate_port(safe))
        return self._managers[safe]

    # ---------- 转发（main.py 端点调用） ----------

    def status(self, username: str) -> dict:
        return self.get(username).status()

    def configure_provider(self, username: str, api_key: str | None, base_url: str | None, model: str | None) -> dict:
        return self.get(username).configure_provider(api_key, base_url, model)

    def start_generation(self, username: str, prompt: str, directory: str | None = None, hex_id: str | None = None) -> dict:
        return self.get(username).start_generation(prompt, directory, hex_id)

    def send_message(self, username: str, session_id: str, text: str) -> dict:
        return self.get(username).send_message(session_id, text)

    def events_stream(self, username: str):
        return self.get(username).events_stream()

    def list_outputs(self, username: str) -> dict:
        return self.get(username).list_outputs()

    def record_run(self, username: str, hex_id: str, mode: str, title: str, status: str) -> dict:
        return self.get(username).record_run(hex_id, mode, title, status)

    def list_runs(self, username: str) -> dict:
        return self.get(username).list_runs()

    def list_run_logs(self, username: str, session_id: str | None = None, limit: int = 20) -> dict:
        return self.get(username).list_run_logs(session_id=session_id, limit=limit)


manager = UserAgentRegistry()
