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
import sys
import threading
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
# 卡片/表格里的产物直达链接需要公网绝对 URL（开发 127.0.0.1 与固定域名不同）
APP_PUBLIC_BASE_URL = os.getenv("APP_PUBLIC_BASE_URL", "https://site.zhjnotfound.top")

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


# ---- IPv4-only CONNECT 代理（绕开 Cloudflare IPv6 出站挂死）----
# 本机网络到 opencode.ai 的 AAAA 段（2606:4700:78::...）丢包 ~66%，Bun（serve 运行时）
# 解析出 IPv6 地址后 TCP 能握手但 TLS/HTTP 层永远卡住，模型请求挂起（升级 opencode、
# 换 key / 换 model 均无效——请求根本没离开 serve 的出站）。
# 修复：给 serve 配本地 CONNECT 代理（backend/ipv4_connect_proxy.py），serve 的 fetch
# 尊重 HTTPS_PROXY 环境变量，代理把目标域名强制解析为 IPv4（172.65.90.20-23 实测通）
# 再建连，TLS 端到端不受影响。serve spawn 时自动保证代理存活。
IPV4_PROXY_PORT = 24444
IPV4_PROXY_URL = f"http://127.0.0.1:{IPV4_PROXY_PORT}"
IPV4_PROXY_SCRIPT = PROJECT_ROOT / "backend" / "ipv4_connect_proxy.py"
_proxy_process: subprocess.Popen | None = None
_proxy_lock = threading.Lock()


def _proxy_alive() -> bool:
    """探测本地 IPv4 代理是否可连（TCP 握手即可，10ms 超时）。"""
    try:
        with socket.create_connection(("127.0.0.1", IPV4_PROXY_PORT), timeout=0.1):
            return True
    except Exception:
        return False


def _ensure_ipv4_proxy() -> None:
    """确保 IPv4-only 代理进程在跑；不在则 spawn。serve spawn 前调用。"""
    global _proxy_process
    with _proxy_lock:
        if _proxy_alive():
            return
        if _proxy_process is not None and _proxy_process.poll() is None:
            _proxy_process.terminate()
        log_handle = open(SERVE_LOG_PATH, "a", encoding="utf-8")
        _proxy_process = subprocess.Popen(
            [sys.executable, str(IPV4_PROXY_SCRIPT)],
            cwd=str(PROJECT_ROOT),
            stdout=log_handle,
            stderr=subprocess.STDOUT,
        )


# 宿主环境注入的、会干扰 opencode provider 出站的变量前缀（Claude Code / 代理管理器）。
# 典型：ANTHROPIC_BASE_URL=http://127.0.0.1:15721 会把 anthropic provider 的请求
# 劫持到本地 Console Go 代理（返回 403 / 挂起）；ANTHROPIC_DEFAULT_*_MODEL* 会改写模型。
# serve 必须只信任 opencode.json 里的显式 baseURL + 本函数注入的 key。
_HOST_ENV_NOISE_PREFIXES = (
    "ANTHROPIC_",
    "OPENAI_",
    "OPENAI_API_",
    "AZURE_OPENAI_",
    "GEMINI_",
)


def _build_serve_env() -> dict:
    """构建 serve 子进程环境：清掉宿主 ANTHROPIC_*/OPENAI_* 噪声变量，
    强制 HTTPS 出站走本地 IPv4-only 代理（绕开 Cloudflare IPv6 挂死），本地请求豁免。"""
    env = dict(os.environ)
    for key in list(env):
        if key.startswith(_HOST_ENV_NOISE_PREFIXES):
            del env[key]
    env["HTTPS_PROXY"] = IPV4_PROXY_URL
    env["HTTP_PROXY"] = IPV4_PROXY_URL
    env["NO_PROXY"] = "127.0.0.1,localhost,::1"
    return env

_AUTH_USERNAME = "opencode"

# 消息 ID → role 映射（用于日志里区分 user 回显与 assistant 输出）
_LOG_ROLES: dict[str, str] = {}


def _sync_feishu_task(hex_id: str, mode: str, title: str, stage: str, username: str,
                      scene_name: str | None = None, output_url: str | None = None) -> None:
    """尽力同步一条生成任务到飞书生产任务表（融合面① IP-03）。

    未配置 / 无权限 / 网络失败一律静默（writer 串行 + 失败记日志），不阻塞、不抛到上层。
    lazy import 避免与 feishu.writer 的 app.agent 引用形成循环导入。
    """
    try:
        from app.feishu import bitable as _feishu_bitable
        from app.feishu import writer as _feishu_writer
        if not _feishu_bitable.client.enabled:
            return
        _feishu_writer.enqueue(
            _feishu_bitable.sync_task, hex_id, mode, title, stage, username,
            scene_name=scene_name, output_url=output_url,
        )
    except Exception:
        pass


def _stage_for_status(status: str) -> str:
    """粗粒度状态 → 表格单选状态（前端六步逐格时用 update_run_stage 覆盖）。"""
    return {
        "generating": "生成中",
        "done": "待审",
        "error": "生成中",
    }.get(status, "生成中")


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
        # 会话 → hex 映射：前端断线后后台监听 serve 事件，靠它把完成状态回写飞书。
        self._session_hex: dict[str, str] = {}
        # 会话 → 阶段标记（群聊追问链路）："elicit" = 追问轮（idle 是"问完在等回答"），
        # "generate" = 正式生成（idle 是"完成"）。默认 generate，前端面板行为不变。
        self._session_phase: dict[str, str] = {}
        # 追问轮 assistant 文本累积：session_id -> 本轮已收到的可见文本（idle 时交给 hook 解析问题）。
        self._elicit_text: dict[str, str] = {}
        # 追问轮文本按 partID 键控累积（updated=全量快照覆盖、delta=增量追加；同一 part 去重）。
        self._elicit_parts: dict[str, dict[str, str]] = {}
        # partID -> part type：delta 事件不携带 part type，靠 updated 事件先登记再反查。
        self._part_types: dict[str, str] = {}
        # 追问轮 idle 回调（由 feishu.events 注册）：(session_id, round_text, error) -> None。
        # agent.py 不 import events（避免循环依赖），只暴露注册口。
        self._elicit_idle_hook = None
        # 设计决策门（群聊链路增强）：该会话的正式生成 prompt 带了 design-gate 契约
        # （design-doc 后 AI 输出〔design-review〕并停下等确认）。generate idle 时若为
        # True 且末条文本含 〔design-review〕 → 判定为"设计决策门"（非完成），转交给
        # _design_gate_idle_hook（events 层发决策卡），等用户确认后再继续。
        self._design_gate_pending: dict[str, bool] = {}
        self._design_gate_idle_hook = None
        # 每步完成状态缓存：hex_id -> step -> {"summary": str, "done": bool}，进度卡片展示 ✓ 链用。
        self._hex_steps: dict[str, dict[str, dict]] = {}
        self._steps_lock = threading.Lock()
        # runs.json 读写锁：前端上报（record_run/update_run_stage）与后台监听线程并发写时防丢写。
        self._runs_lock = threading.Lock()
        # 后台事件监听线程只启动一次（daemon，随进程退出）。
        self._watcher_started = False
        self._watcher_lock = threading.Lock()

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
        # 先保证 IPv4 出站代理在跑（serve 的网络栈靠它绕开 Cloudflare IPv6 挂死）。
        _ensure_ipv4_proxy()
        binary = _resolve_opencode_binary()
        log_handle = open(SERVE_LOG_PATH, "a", encoding="utf-8")
        env = _build_serve_env()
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

    def set_elicit_idle_hook(self, hook) -> None:
        """注册追问轮 idle 回调（feishu.events 调用，幂等覆盖）。"""
        self._elicit_idle_hook = hook

    def set_design_gate_idle_hook(self, hook) -> None:
        """注册设计决策门 idle 回调（feishu.events 调用，幂等覆盖）。"""
        self._design_gate_idle_hook = hook

    # ---------- 生成会话 ----------

    def start_generation(self, prompt: str, directory: str | None = None, hex_id: str | None = None,
                         phase: str = "generate", gate: bool = False) -> dict:
        """创建该用户的 opencode 会话并以异步方式发送 prompt，立即返回会话 ID。

        隔离策略（两层）：
        - 用户层：产物写在 agent-output/<username>/ 下
        - 会话层：每次生成一个专属 agent-output/<username>/<hex>/ 隔离目录
        hex_id 由前端预生成并拼进 prompt；后端用它建目录。生成结束后由
        list_outputs 校验产物路径（只认该用户 hex 目录内）。
        """
        self.ensure_ready()
        # 后台 watcher 必须在会话创建前订阅 serve /event，否则会话在 watcher 连上之前
        # 就 idle 时会错过终结事件（快速会话尤其明显）。watcher 只启动一次，幂等。
        self._ensure_background_watcher()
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
        # 会话创建即记录归属（prompt_async 之前）：后台监听靠它把完成状态回写 runs + 飞书。
        # 不能等到 prompt 提交后再记——快速会话可能在提交后瞬间 idle，映射未就位会漏。
        self._session_hex[session_id] = hexid
        # 阶段标记：elicit = 追问轮（群聊问答链路），generate = 正式生成（默认）。
        self._session_phase[session_id] = phase
        # 设计决策门：gate=True 表示该 prompt 带 design-gate 契约（design-doc 后
        # 〔design-review〕停下等确认），generate idle 时由 _mark_session_terminal 拦截。
        if gate:
            self._design_gate_pending[session_id] = True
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

    def send_message(self, session_id: str, text: str, phase: str | None = None,
                     gate: bool = False) -> dict:
        """向已有会话追加一条用户消息（追问轮次复用同一会话）。

        教研提需的 brainstorm 追问：每轮 = 一次 prompt_async（问一个问题等老师回答），
        SSE 事件流（/api/agent/events）保持同一连接跨轮透传，不重建会话。
        phase 非 None 时更新会话阶段标记：切 "elicit" 清空上一轮文本累积（新一轮从零收），
        切 "generate" 表示追问收敛、后续 idle 恢复"生成完成"语义。
        gate=True 表示该消息带设计决策门契约（等待用户确认的正式生成 prompt）。
        """
        self.ensure_ready()
        if phase is not None:
            self._session_phase[session_id] = phase
            if phase == "elicit":
                self._elicit_text[session_id] = ""
                self._elicit_parts[session_id] = {}
        if gate:
            self._design_gate_pending[session_id] = True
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

    # ---------- 后台事件监听（前端断线兜底） ----------
    # 前端关网页后，events_stream 的 StreamingResponse 会被取消，serve 事件没人消费，
    # 六步状态上报停住 → 飞书表格永远停在"生成中"。这里由后端独立拉一条 serve /event
    # 连接（daemon 线程，随进程退出），在会话终态（idle/error）时自动回写 runs + 飞书。

    def _ensure_background_watcher(self) -> None:
        if self._watcher_started:
            return
        with self._watcher_lock:
            if self._watcher_started:
                return
            self._watcher_started = True
            thread = threading.Thread(
                target=self._watch_serve_events_loop,
                daemon=True,
                name=f"oc-watch-{self.username}",
            )
            thread.start()

    def _watch_serve_events_loop(self) -> None:
        """独立订阅 serve /event，断线自动重连；会话 idle/error 时回写状态。"""
        while True:
            try:
                if not self._is_healthy():
                    time.sleep(3)
                    continue
                with httpx.stream(
                    "GET", f"{self.base_url}/event", auth=self._auth(), timeout=None, trust_env=False
                ) as resp:
                    buf = b""
                    for chunk in resp.iter_bytes():
                        buf += chunk
                        while b"\n\n" in buf:
                            frame, buf = buf.split(b"\n\n", 1)
                            line = frame.split(b"\n")[0].strip()
                            if line.startswith(b"data: "):
                                self._on_background_event(line[6:])
            except Exception as exc:
                _log_run(self.username, None, f"后台监听断线重连: {type(exc).__name__}: {str(exc)[:120]}")
                time.sleep(3)

    def _on_background_event(self, raw: bytes) -> None:
        try:
            event = json.loads(raw.decode("utf-8", errors="replace"))
        except Exception:
            return
        etype = event.get("type", "")
        props = event.get("properties", {}) or {}
        sid = props.get("sessionID") or props.get("session_id")
        if not sid:
            return
        if etype == "session.idle":
            self._mark_session_terminal(sid, error=False)
        elif etype == "session.error":
            self._mark_session_terminal(sid, error=True)
        elif etype == "message.updated":
            info = props.get("info", {}) or {}
            mid, role = info.get("id"), info.get("role")
            if mid and role:
                _LOG_ROLES[mid] = role  # 与前端 SSE 路径共用角色表，识别 assistant 文本
        elif etype == "message.part.updated":
            part = props.get("part", {}) or {}
            ptype = part.get("type")
            pid = str(part.get("id") or "")
            if pid and ptype:
                self._part_types[pid] = ptype
            if ptype == "text" and part.get("text"):
                if _LOG_ROLES.get(part.get("messageID")) == "assistant":
                    # 追问轮文本累积：idle 时整轮交给 elicit 钩子解析问题。
                    # updated 是累计全量快照 → 同 partID 覆盖（追加会重复计数）。
                    if self._session_phase.get(sid) == "elicit":
                        parts = self._elicit_parts.setdefault(sid, {})
                        parts[pid or part["text"]] = part["text"]
                        self._elicit_text[sid] = "".join(parts.values())
                    self._check_stage_mark(sid, part["text"])
            elif ptype == "tool" and part.get("tool") == "todowrite":
                # 兜底：模型可能不打 〔stepkey✓〕 标记（长视频任务实测会丢契约），
                # 从 todowrite 的结构化 todo 状态推断步骤完成（每个 todo 变 completed 推一张）。
                self._check_todo_progress(sid, part)
        elif etype == "message.part.delta":
            # 文本流式增量（opencode 1.18：正文靠 delta 流，updated 可能不带 text）。
            # delta 不带 part type：优先查 _part_types，落空用 field=="text" 判定。
            if props.get("field") == "text" or self._part_types.get(str(props.get("partID") or "")) == "text":
                pid = str(props.get("partID") or "")
                delta = str(props.get("delta") or "")
                if pid and delta and self._session_phase.get(sid) == "elicit":
                    parts = self._elicit_parts.setdefault(sid, {})
                    parts[pid] = parts.get(pid, "") + delta
                    self._elicit_text[sid] = "".join(parts.values())

    # 步骤序列（进度卡片 ✓ 链按此顺序显示；solve/elicit 模式各自序列在 im.MODE_STEPS）
    _STEP_SEQUENCE = ("elicit", "design-doc", "skeleton-match", "produce", "render", "verify")

    @staticmethod
    def _mode_step_sequence(mode: str) -> tuple[str, ...]:
        """按模式返回步骤序列（与 im.MODE_STEPS 对齐），未知模式回落 video 序列。"""
        try:
            from app.feishu.im import MODE_STEPS
            return MODE_STEPS.get(mode, ()) or AgentManager._STEP_SEQUENCE
        except Exception:
            return AgentManager._STEP_SEQUENCE

    def _steps_done_list(self, hex_id: str, mode: str = "") -> list[str]:
        """按步骤序列顺序返回已完成步骤 key 列表（进度卡片 ✓ 链）。"""
        seq = self._mode_step_sequence(mode)
        with self._steps_lock:
            cache = self._hex_steps.get(hex_id, {})
            return [k for k in seq if cache.get(k, {}).get("done")]

    def _check_stage_mark(self, session_id: str, text: str) -> None:
        """解析 assistant 文本里的阶段标记 → 更新步骤缓存 + 推送飞书进度卡片（IP-05）。

        同时处理开始标记〔key〕与完成标记〔key✓〕：
        - 开始标记：记录该步摘要（标记后文本，契约要求 1~3 句公开摘要），不推卡片；
        - 完成标记：置 done + 带步骤链/摘要推送进度卡片。
        幂等由 im 层 (receive_id, hex_id, step) 去重保证。SSE/事件流路径只入队 writer。
        """
        if "〔" not in text:
            return
        # 显式排除非步骤标记：〔design-review〕是设计决策门的暂停标记（带内容、不带 ✓），
        # 不是步骤完成/开始标记，混进 cache 会污染 ✓ 链。
        marks = [
            m for m in re.finditer(r"〔([a-z][a-z-]*)(✓)?〕", text)
            if m.group(1) != "design-review"
        ]
        if not marks:
            return
        hex_id = self._session_hex.get(session_id)
        if not hex_id:
            return
        runs = self._load_runs()
        existing = next((r for r in runs if r.get("hex_id") == hex_id), None)
        if not existing:
            return
        mode = existing.get("mode", "")
        with self._steps_lock:
            cache = self._hex_steps.setdefault(hex_id, {})
            # 1) 开始标记〔key〕：记录该步摘要（标记后文本；流式 part 可能为空则保留已有）
            for m in marks:
                key = m.group(1)
                if not key or m.group(2):
                    continue
                after = text[m.end():].strip()[:40]
                if after:
                    cache.setdefault(key, {"summary": "", "done": False})["summary"] = after
            # 2) 完成标记〔key✓〕：置 done + 推送（摘要取缓存，流式最后一个完成标记）
            done_step, done_entry = None, None
            for m in marks:
                key, mark_done = m.group(1), bool(m.group(2))
                if not key:
                    continue
                if mark_done:
                    entry = cache.setdefault(key, {"summary": "", "done": False})
                    entry["done"] = True
                    after = text[m.end():].strip()[:40]
                    if after:
                        entry["summary"] = after
                    done_step, done_entry = key, entry
            if done_step is None:
                return
            steps_done = self._steps_done_list(hex_id, mode)
        recv = existing.get("receiver")
        receiver = tuple(recv) if isinstance(recv, list) and len(recv) == 2 else None
        try:
            from app.feishu import writer as _feishu_writer
            from app.feishu.im import notify_progress
            _feishu_writer.enqueue(
                notify_progress, hex_id, existing.get("mode", ""),
                done_step, existing.get("title", "") or "", receiver,
                steps_done, done_entry.get("summary", ""),
            )
        except Exception:
            pass

    # todo 标题 → 步骤 key 的匹配线索（与 im.MODE_STEPS 的 video 序列一致）
    _TODO_STEP_HINTS = {
        "elicit": ("elicit", "需求", "追问", "细化"),
        "design-doc": ("design-doc", "设计文档", "设计"),
        "skeleton-match": ("skeleton-match", "骨架", "匹配"),
        "produce": ("produce", "场景", "生产", "代码"),
        "render": ("render", "渲染"),
        "verify": ("verify", "自验", "审查", "验证"),
    }

    def _check_todo_progress(self, session_id: str, part: dict) -> None:
        """兜底进度：todowrite 事件里 completed 的 todo → 按标题匹配步骤 key → 推送进度卡片。

        与 _check_stage_mark 相同的推送契约（receiver 从 runs 读、writer 入队、im 幂等）；
        同一 (receive_id, hex_id, step) 只推一次，与标记路径互不冲突。
        """
        try:
            state = part.get("state")
            if isinstance(state, str):
                state = json.loads(state)
            todos = (state or {}).get("todos") or []
            completed = [t for t in todos if isinstance(t, dict) and t.get("status") == "completed"]
            if not completed:
                return
            hex_id = self._session_hex.get(session_id)
            if not hex_id:
                return
            runs = self._load_runs()
            existing = next((r for r in runs if r.get("hex_id") == hex_id), None)
            if not existing:
                return
            recv = existing.get("receiver")
            receiver = tuple(recv) if isinstance(recv, list) and len(recv) == 2 else None
            from app.feishu import writer as _feishu_writer
            from app.feishu.im import notify_progress
            mode = existing.get("mode", "")
            for todo in completed:
                text = str(todo.get("content", ""))
                low = text.lower()
                step = next((k for k, hints in self._TODO_STEP_HINTS.items()
                             if k in low or any(h in low for h in hints)), None)
                if not step:
                    continue
                # 更新步骤缓存（✓ 链用），摘要取 todo 标题
                with self._steps_lock:
                    cache = self._hex_steps.setdefault(hex_id, {})
                    entry = cache.setdefault(step, {"summary": "", "done": False})
                    entry["done"] = True
                    entry["summary"] = text[:30]
                    steps_done = self._steps_done_list(hex_id, mode)
                _feishu_writer.enqueue(
                    notify_progress, hex_id, mode, step, text[:30], receiver,
                    steps_done, entry.get("summary", ""),
                )
        except Exception:
            pass

    def _fetch_last_assistant_text(self, session_id: str) -> str:
        """从 serve 消息 API 拉最后一条 assistant 消息的可见文本（elicit idle 竞态兜底）。

        SSE 事件时序不保证 idle 前收到最终文本快照，以 serve 端持久化的消息为准。
        """
        try:
            resp = httpx.get(
                f"{self.base_url}/session/{session_id}/message",
                auth=self._auth(),
                params={"limit": 10},
                timeout=10,
                trust_env=False,
            )
            resp.raise_for_status()
            for msg in reversed(resp.json() or []):
                # serve 消息结构是 {"info": {...}, "parts": [...]}，角色在 info.role
                role = (msg.get("info") or {}).get("role") or msg.get("role")
                if role != "assistant":
                    continue
                return "".join(
                    str(p.get("text", "")) for p in (msg.get("parts") or [])
                    if p.get("type") == "text"
                )
        except Exception:
            pass
        return ""

    def _mark_session_terminal(self, session_id: str, error: bool) -> None:
        """会话终结（idle/error）→ 若该 hex 仍在进行中，则回写 done/error + 飞书。

        幂等：runs 里 status 已是 done/error 则跳过（避免覆盖前端刚上报的终态）。
        阶段语义：
        - elicit 追问轮（群聊问答链路）：idle = "本轮问完在等回答" → 把整轮文本交给
          events 层 hook 解析问题发卡片，**不标 done**（后续还有生成轮）。
        - generate 正式生成：idle = 全部完成 → 回写 done + 完成卡片。
        旧链路（无 phase 标记）回落 mode == "elicit" 判断：前端面板行为不变。
        """
        hex_id = self._session_hex.get(session_id)
        if not hex_id:
            return
        phase = self._session_phase.get(session_id, "")
        if error:
            # 追问轮失败：通知 events 层清理 pending（发中断卡片）
            hook = self._elicit_idle_hook
            if phase == "elicit" and hook:
                try:
                    hook(session_id, "", True)
                except Exception:
                    pass
        elif phase == "elicit":
            # 追问轮 idle：把本轮累积文本交给 hook，由 events 层解析问题/发卡片
            round_text = self._elicit_text.pop(session_id, "")
            self._elicit_parts.pop(session_id, None)
            if not round_text.strip():
                # SSE 竞态兜底：updated/delta 都没攒到（idle 先于最终文本事件），
                # 直接从 serve 消息 API 拉最后一条 assistant 文本（权威终态）。
                round_text = self._fetch_last_assistant_text(session_id)
            hook = self._elicit_idle_hook
            if hook:
                try:
                    hook(session_id, round_text, False)
                except Exception:
                    pass
            return  # 追问轮结束 ≠ 整轮完成，不回写 done
        if phase == "generate" and self._design_gate_pending.get(session_id):
            # 设计决策门：正式生成 prompt 带 gate 契约（design-doc 后 AI 输出
            # 〔design-review〕决策摘要并停下等确认）。idle 时末条文本含标记 →
            # 一次性转交 hook 发决策卡（等用户确认后继续），不标 done。
            last_text = self._fetch_last_assistant_text(session_id)
            if "〔design-review〕" in last_text:
                self._design_gate_pending.pop(session_id, None)  # 防 idle 重放重复发卡
                hook = self._design_gate_idle_hook
                if hook:
                    try:
                        hook(session_id, last_text)
                    except Exception:
                        pass
                return
            # 契约未守（AI 没输出标记）：回落正常完成回写，不留死锁
        with self._runs_lock:
            runs = self._load_runs()
            existing = next((r for r in runs if r.get("hex_id") == hex_id), None)
            if not existing:
                return
            mode = existing.get("mode", "")
            if mode == "elicit" and not error:
                return  # 追问模式一轮结束 ≠ 整轮完成（无 phase 标记的旧链路兜底）
            if existing.get("status") in ("done", "error"):
                return  # 已终结，避免重复回写
            status = "error" if error else "done"
            existing["status"] = status
            if not error:
                existing["stage"] = "待审"
            self._save_runs(runs)
            run_mode, run_title = existing.get("mode", ""), existing.get("title", "")
            _log_run(self.username, session_id, f"后台监听: 会话 {status} → 回写 stage")
        # 终态：清理会话级缓存（顺带修复 _session_hex 长期会话泄漏）
        self._session_hex.pop(session_id, None)
        self._session_phase.pop(session_id, None)
        self._elicit_text.pop(session_id, None)
        self._elicit_parts.pop(session_id, None)
        self._design_gate_pending.pop(session_id, None)
        with self._steps_lock:
            self._hex_steps.pop(hex_id, None)
        _sync_feishu_task(
            hex_id, run_mode, run_title,
            "生成中" if error else "待审",
            self.username,
            output_url=self._output_url_for(hex_id),
        )
        if not error:
            # IP-02: 会话终态标 done 后，推送「生成完成」卡片。
            # 接收方优先事件来源 receiver（runs 记录，群内 @机器人 触发时是来源群），
            # 回落 im._resolve_receiver（FEISHU_CHAT_ID / FEISHU_DEV_OPEN_ID）。
            try:
                from app.feishu import writer as _feishu_writer
                from app.feishu.im import notify_agent_done
                recv = existing.get("receiver")
                receiver = tuple(recv) if isinstance(recv, list) and len(recv) == 2 else None
                _feishu_writer.enqueue(notify_agent_done, self.username, hex_id, run_mode, run_title, receiver)
            except Exception:
                pass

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

    def record_run(self, hex_id: str, mode: str, title: str, status: str, stage: str | None = None,
                   session_id: str | None = None, receiver: tuple[str, str] | None = None) -> dict:
        """按 hex 目录 upsert 一条运行记录（mode/title/status/stage 由前端上报）。

        粗粒度两次上报（generating / done|error）→ 表格先得"生成中/完成"两态；
        前端六步逐格时再调 update_run_stage 覆盖更细的状态。
        session_id 记录对应 opencode 会话，供历史话题"接着看进度"恢复使用。
        receiver=(receive_id_type, receive_id) 记录飞书卡片接收方（群内 @机器人 触发时
        是来源群/私聊），后台 watcher 推完成/进度卡片时发回同一个地方。
        """
        with self._runs_lock:
            runs = self._load_runs()
            now = int(time.time() * 1000)
            existing = next((r for r in runs if r.get("hex_id") == hex_id), None)
            if existing:
                existing.update({"mode": mode, "title": title, "status": status})
                if stage:
                    existing["stage"] = stage
                if session_id:
                    existing["session_id"] = session_id
                if receiver and receiver[0] and receiver[1]:
                    existing["receiver"] = [receiver[0], receiver[1]]
                if not existing.get("created_at"):
                    existing["created_at"] = now
            else:
                runs.append({
                    "hex_id": hex_id,
                    "mode": mode,
                    "title": title,
                    "status": status,
                    "stage": stage or None,
                    "session_id": session_id or None,
                    "receiver": [receiver[0], receiver[1]] if receiver and receiver[0] and receiver[1] else None,
                    "created_at": now,
                })
            self._save_runs(runs)
        _sync_feishu_task(
            hex_id, mode, title,
            stage or _stage_for_status(status),
            self.username,
            output_url=self._output_url_for(hex_id),
        )
        return {"ok": True, "hex_id": hex_id}

    def _output_url_for(self, hex_id: str) -> str | None:
        """从 hex 目录推导产物直达 URL（video 产物用 ?hex=，交互 spec 用 ?file=）。

        ?file= 必须带完整相对路径 username/hex/file.ts（list_outputs 返回的格式，
        前端 specFiles.includes(urlFile) 精确匹配），只传 hex/name 会匹配失败落到列表第一个 spec。
        """
        outputs = self.list_outputs().get("files", [])
        for f in outputs:
            parts = f.split("/")
            if len(parts) >= 2 and parts[1] == hex_id:
                if f.endswith(".ts"):
                    return f"{APP_PUBLIC_BASE_URL}/interactive/agent-output?file={f}"
                return f"{APP_PUBLIC_BASE_URL}/interactive/agent-output?hex={hex_id}"
        return None

    def update_run_stage(self, hex_id: str, stage: str) -> dict:
        """前端逐格上报六步状态 → 更新 runs.json stage + 同步飞书表格。"""
        with self._runs_lock:
            runs = self._load_runs()
            for r in runs:
                if r.get("hex_id") == hex_id:
                    r["stage"] = stage
                    self._save_runs(runs)
                    mode, title = r.get("mode", ""), r.get("title", "")
                    break
            else:
                return {"ok": False, "reason": "not_found"}
        _sync_feishu_task(
            hex_id, mode, title, stage, self.username,
            output_url=self._output_url_for(hex_id),
        )
        return {"ok": True, "hex_id": hex_id, "stage": stage}

    def list_feishu_tasks(self) -> dict:
        """读取飞书生产任务表（/generate 看板数据源）。未配置时回落本地 runs。"""
        try:
            from app.feishu import bitable as _feishu_bitable
            return _feishu_bitable.list_tasks()
        except Exception:
            return {"enabled": False, "tasks": []}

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
                    "stage": r.get("stage"),
                    "created_at": r.get("created_at", 0),
                    "files": sorted(files_by_dir.get(hex_id, [])),
                }
            )
        result.sort(key=lambda r: r["created_at"], reverse=True)
        return {"runs": result}

    def cancel_session(self, session_id: str) -> dict:
        """取消 serve 会话（设计决策门取消 / 历史清理用）。

        取消后 watcher 收到会话终结 → 该 hex 运行记录回写 error（不发完成卡片）。
        """
        try:
            self.ensure_ready()
            resp = httpx.post(
                f"{self.base_url}/session/{session_id}/cancel",
                auth=self._auth(), timeout=10, trust_env=False,
            )
            resp.raise_for_status()
            _log_run(self.username, session_id, "会话已取消")
            return {"ok": True}
        except Exception as exc:
            _log_run(self.username, session_id, f"取消会话失败: {exc}")
            return {"ok": False, "error": f"{type(exc).__name__}: {exc}"}

    def resume_run(self, hex_id: str) -> dict:
        """恢复一条历史生成：按 hex 查 session_id，拉 serve 会话历史消息转成事件数组。

        前端点历史话题里"进行中"的记录时调用：用返回的事件重放重建 runState（
        已有进度立刻可见），再重新订阅 /api/agent/events 接续实时事件。
        会话已结束（serve 里找不到）→ 返回 done/error 状态，前端直接展示终态。
        """
        runs = self._load_runs()
        run = next((r for r in runs if r.get("hex_id") == hex_id), None)
        if not run:
            return {"ok": False, "reason": "not_found", "hex_id": hex_id}
        session_id = run.get("session_id")
        if not session_id:
            # 旧记录没存 session_id：无法恢复进度，让前端按 status 显示（done 看产物，error 看错误）
            return {
                "ok": True, "hex_id": hex_id,
                "mode": run.get("mode", "elicit"),
                "status": run.get("status", "done"),
                "session_id": None, "events": [], "resumable": False,
            }
        try:
            self.ensure_ready()
            session_resp = httpx.get(
                f"{self.base_url}/session/{session_id}",
                auth=self._auth(), timeout=10, trust_env=False,
            )
        except Exception:
            return {"ok": False, "reason": "serve_unavailable", "hex_id": hex_id}
        if session_resp.status_code != 200:
            # serve 里找不到该会话（已清理/重建）：展示 runs 里的终态
            return {
                "ok": True, "hex_id": hex_id,
                "mode": run.get("mode", "elicit"),
                "status": run.get("status", "done"),
                "session_id": None, "events": [], "resumable": False,
            }
        # serve 会话还在 → 拉历史消息转事件（message.updated / message.part.updated）
        try:
            msgs_resp = httpx.get(
                f"{self.base_url}/session/{session_id}/message",
                auth=self._auth(), timeout=15, trust_env=False,
            )
            messages = msgs_resp.json() if msgs_resp.status_code == 200 else []
        except Exception:
            messages = []
        events: list[dict] = []
        for msg in messages or []:
            info = msg.get("info") or {}
            msg_id = info.get("id")
            role = info.get("role")
            if not msg_id:
                continue
            events.append({"type": "message.updated", "properties": {"sessionID": session_id, "info": info}})
            for part in msg.get("parts") or []:
                if not isinstance(part, dict) or "id" not in part:
                    continue
                p = dict(part)
                p.setdefault("messageID", msg_id)
                p.setdefault("sessionID", session_id)
                events.append({"type": "message.part.updated", "properties": {"sessionID": session_id, "part": p}})
        # 会话是否还在跑：serve 会话摘要里有 tokens/cost 但无终态标志；
        # 用最后一条 assistant 消息是否有 finish 字段判断（finish="stop" 说明这轮已结束）。
        finished = False
        for msg in reversed(messages or []):
            info = msg.get("info") or {}
            if info.get("role") == "assistant":
                finished = bool(info.get("finish"))
                break
        return {
            "ok": True, "hex_id": hex_id,
            "mode": run.get("mode", "elicit"),
            "status": "done" if finished else (run.get("status") or "generating"),
            "session_id": session_id, "events": events, "resumable": True, "finished": finished,
        }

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

    def start_generation(self, username: str, prompt: str, directory: str | None = None,
                         hex_id: str | None = None, phase: str = "generate",
                         gate: bool = False) -> dict:
        return self.get(username).start_generation(prompt, directory, hex_id, phase=phase, gate=gate)

    def send_message(self, username: str, session_id: str, text: str, phase: str | None = None,
                     gate: bool = False) -> dict:
        return self.get(username).send_message(session_id, text, phase=phase, gate=gate)

    def set_elicit_idle_hook(self, username: str, hook) -> None:
        self.get(username).set_elicit_idle_hook(hook)

    def set_design_gate_idle_hook(self, username: str, hook) -> None:
        self.get(username).set_design_gate_idle_hook(hook)

    def cancel_session(self, username: str, session_id: str) -> dict:
        return self.get(username).cancel_session(session_id)

    def events_stream(self, username: str):
        return self.get(username).events_stream()

    def list_outputs(self, username: str) -> dict:
        return self.get(username).list_outputs()

    def record_run(self, username: str, hex_id: str, mode: str, title: str, status: str,
                   stage: str | None = None, session_id: str | None = None,
                   receiver: tuple[str, str] | None = None) -> dict:
        return self.get(username).record_run(hex_id, mode, title, status, stage=stage,
                                             session_id=session_id, receiver=receiver)

    def update_run_stage(self, username: str, hex_id: str, stage: str) -> dict:
        return self.get(username).update_run_stage(hex_id, stage)

    def list_feishu_tasks(self, username: str) -> dict:
        return self.get(username).list_feishu_tasks()

    def list_runs(self, username: str) -> dict:
        return self.get(username).list_runs()

    def resume_run(self, username: str, hex_id: str) -> dict:
        return self.get(username).resume_run(hex_id)

    def list_run_logs(self, username: str, session_id: str | None = None, limit: int = 20) -> dict:
        return self.get(username).list_run_logs(session_id=session_id, limit=limit)


manager = UserAgentRegistry()
