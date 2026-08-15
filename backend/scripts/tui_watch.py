"""TUI 实时监控 opencode serve 会话：复刻前端 agentEventMapping 的工具流展示，整屏重绘不刷屏。

用法：cd backend && python scripts/tui_watch.py <session_id> [hex_id]

- 面板：六步进度卡 + 当前动作 + 工具流时间线（最近 12 条）+ 最近思考摘要
- 事件驱动整屏重绘（ANSI 清屏后重画，固定行数），不追加滚动 → 不刷屏
- 完整事件详情落盘 logs/watch_<session>.log，想看细节直接开文件
- q 退出（Ctrl+C 也可）

事件契约与 frontend/src/agentEventMapping.ts 一致（opencode 1.18 serve 实测）：
- 工具调用走 message.part.updated（part.type="tool"）
- 文本走 message.part.updated + message.part.delta（增量）
- 完成走 session.idle，失败走 session.error
"""
from __future__ import annotations

import io
import json
import queue
import re
import sys
import threading
import time
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx

# ---------- 常量 ----------
PORT = 4404
STEP_LABELS = {
    "elicit": "需求追问",
    "analyze": "题目分析",
    "solve": "代码求解",
    "design": "互动设计",
    "design-doc": "设计文档",
    "skeleton-match": "骨架匹配",
    "spec-match": "骨架匹配",
    "produce": "场景生产",
    "render": "渲染成片",
    "verify": "自验审查",
}
# video 六步序列（可被文本标记动态扩充）
DEFAULT_STEPS = ["elicit", "design-doc", "skeleton-match", "produce", "render", "verify"]
_STEP_KEY_RE = re.compile(r"〔([a-zA-Z-]+)(✓)?〕")
# todowrite 兜底：todo 标题关键词 → 步骤 key（与 agent.py 的 _TODO_STEP_HINTS 对齐）
_TODO_STEP_HINTS: dict[str, tuple[str, ...]] = {
    "elicit": ("elicit", "需求", "追问", "细化"),
    "design-doc": ("design-doc", "设计文档", "设计"),
    "skeleton-match": ("skeleton-match", "骨架", "匹配"),
    "spec-match": ("spec-match", "骨架", "匹配"),
    "produce": ("produce", "场景", "生产", "代码"),
    "render": ("render", "渲染"),
    "verify": ("verify", "自验", "审查", "验证"),
}


def _match_todo_step(text: str) -> str | None:
    low = text.lower()
    for key, hints in _TODO_STEP_HINTS.items():
        if key in low or any(h in low for h in hints):
            return key
    return None

# ---------- ANSI ----------
C_RESET = "\x1b[0m"
C_DIM = "\x1b[2m"
C_GREEN = "\x1b[32m"
C_YELLOW = "\x1b[33m"
C_RED = "\x1b[31m"
C_CYAN = "\x1b[36m"
C_MAGENTA = "\x1b[35m"
C_BOLD = "\x1b[1m"
C_GRAY = "\x1b[90m"


# ---------- 工具流条目 ----------
class ToolItem:
    def __init__(self, kind: str, label: str, status: str = "running"):
        self.kind = kind  # shell / skill / agent / turn / reasoning
        self.label = label  # 单行展示文本
        self.status = status  # running / done / error
        self.ts = time.time()


def tool_label(tool: str) -> str:
    return {"read": "读取", "glob": "查找", "write": "写入", "edit": "编辑",
            "bash": "运行命令", "skill": "加载skill"}.get(tool, f"调用{tool}")


def tool_target(tool: str, input_: dict) -> str:
    if tool in ("read", "write", "edit"):
        fp = input_.get("filePath", "")
        if isinstance(fp, str):
            return fp.split("/")[-1].split("\\")[-1]
    if tool == "glob":
        pat = input_.get("pattern", "")
        return pat if isinstance(pat, str) else ""
    return ""


# ---------- 状态 ----------
class WatchState:
    def __init__(self, sid: str, hex_id: str):
        self.sid = sid
        self.hex_id = hex_id
        self.mode = "video"
        self.statuses: dict[str, str] = {}  # step -> pending/running/done
        self.summaries: dict[str, str] = {}
        self.steps: list[str] = []  # 已出现的步骤（动态）
        self.running_summary = ""
        self.flow: list[ToolItem] = []
        self.done = False
        self.error: str | None = None
        self.tokens_in = 0
        self.tokens_out = 0
        self.msg_count = 0
        self.last_event_ts = time.time()
        self.last_render_ts = 0.0
        # 内部
        self._text_buffer = ""
        self._running_step: str | None = None
        self._part_types: dict[str, str] = {}  # partID -> part type（delta 事件没有 partType 字段，靠这个查）
        self._reasoning_by_part: dict[str, str] = {}  # partID -> 已聚合 reasoning 文本
        self._part_text: dict[str, str] = {}  # partID -> 全量文本（updated 是全量，delta 是增量，同键覆盖/追加）
        self._part_order: list[str] = []  # text part 出现顺序

    # ---- 工具流 ----
    def flow_push(self, item: ToolItem) -> None:
        self.flow.append(item)
        if len(self.flow) > 40:
            self.flow = self.flow[-40:]

    def _flow_find(self, kind: str, label: str) -> ToolItem | None:
        for it in reversed(self.flow):
            if it.kind == kind and it.label == label:
                return it
        return None

    # ---- 文本标记推进（复刻前端 applyMarksFromBuffer） ----
    def apply_text(self, text: str) -> None:
        self._text_buffer = (self._text_buffer + text)[-12000:]
        self._apply_marks()

    def set_part_text(self, part_id: str, text: str, incremental: bool = False) -> None:
        """按 partID 键控存储文本（updated=全量覆盖，delta=增量追加），再重拼缓冲扫标记。"""
        if not part_id:
            self.apply_text(text)
            return
        if incremental:
            self._part_text[part_id] = self._part_text.get(part_id, "") + text
        else:
            self._part_text[part_id] = text
        if part_id not in self._part_order:
            self._part_order.append(part_id)
        self._text_buffer = "".join(self._part_text.get(p, "") for p in self._part_order)[-12000:]
        self._apply_marks()

    def _apply_marks(self) -> None:
        buf = self._text_buffer
        marks = []
        for m in _STEP_KEY_RE.finditer(buf):
            marks.append((m.group(1), bool(m.group(2)), m.end()))
        if not marks:
            return
        # 动态加入步骤（含跳步补齐）
        known = [k for k, _d, _i in marks if k in DEFAULT_STEPS or k in STEP_LABELS]
        for k in known:
            if k not in self.statuses:
                self.statuses[k] = "pending"
            if k not in self.steps:
                self.steps.append(k)
        # 推进状态
        for key, done, _idx in marks:
            if key not in self.statuses:
                continue
            if done:
                self.statuses[key] = "done"
            elif self.statuses.get(key) != "done":
                self.statuses[key] = "running"
                self._running_step = key
        # running 步摘要：最后一个"开始"标记之后的文本
        last_start = None
        for key, done, end_idx in marks:
            if not done:
                last_start = (key, end_idx)
        if last_start and self.statuses.get(last_start[0]) == "running":
            self.running_summary = buf[last_start[1]:].strip()[:300]
        # 完成判定：最后一步 done
        seq = [k for k in DEFAULT_STEPS if k in self.statuses] or list(self.statuses)
        if seq and all(self.statuses.get(k) == "done" for k in seq):
            self.done = True


# ---------- 渲染 ----------
def render(st: WatchState, start_ts: float) -> str:
    lines: list[str] = []
    idle = time.time() - st.last_event_ts
    status_txt = "✅ 已完成" if st.done else ("❌ 失败" if st.error else "🔄 生成中")
    hex_txt = f"  hex: {st.hex_id}" if st.hex_id else ""
    lines.append(f"{C_BOLD}══ 算法教学 Agent 实时监控 ══{C_RESET} {C_DIM}ses {st.sid}  {st.hex_id}{C_RESET}")
    lines.append(
        f"{C_DIM}模式 {st.mode}   运行 {(time.time()-start_ts):.0f}s   空闲 {idle:.0f}s   "
        f"tokens in {st.tokens_in/1000:.1f}k / out {st.tokens_out/1000:.1f}k   "
        f"消息 {st.msg_count}{C_RESET}"
    )
    lines.append(f"状态：{C_YELLOW}{status_txt}{C_RESET}")
    lines.append("")

    # 六步卡
    seq = st.steps or DEFAULT_STEPS
    lines.append(f"{C_BOLD}── 流程进度 ──{C_RESET}")
    for k in seq:
        name = STEP_LABELS.get(k, k)
        s = st.statuses.get(k, "pending")
        if s == "done":
            mark = f"{C_GREEN}✓{C_RESET}"
        elif s == "running":
            mark = f"{C_YELLOW}▶{C_RESET}"
        else:
            mark = f"{C_GRAY}○{C_RESET}"
        summary = st.summaries.get(k) or (st.running_summary if s == "running" else "")
        summary = f"  {C_DIM}{summary[:60]}{C_RESET}" if summary else ""
        lines.append(f"  {mark} {name}{summary}")
    lines.append("")

    # 当前动作 + 最近思考
    running_items = [it for it in st.flow if it.status == "running"]
    if running_items:
        cur = running_items[-1]
        lines.append(f"{C_BOLD}── 当前动作 ──{C_RESET}")
        lines.append(f"  {C_YELLOW}▶{C_RESET} {cur.label}")
        lines.append("")
    # 最近思考（从聚合缓存取，防反复覆盖）
    latest_reason = ""
    for it in reversed(st.flow):
        if it.kind == "reasoning" and it.label.startswith("@"):
            latest_reason = st._reasoning_by_part.get(it.label[1:], "")
            break
    if latest_reason:
        lines.append(f"{C_BOLD}── 最近思考 ──{C_RESET}")
        lines.append(f"  {C_DIM}{latest_reason.strip()[:120]}{C_RESET}")

    # 工具流时间线（最近 12 条，不含 reasoning）
    lines.append("")
    lines.append(f"{C_BOLD}── 工具流（最近 {min(12, len(st.flow))} 条）──{C_RESET}")
    recent = [it for it in st.flow if it.kind != "reasoning"][-12:]
    for it in reversed(recent):
        if it.status == "done":
            badge = f"{C_GREEN}✓{C_RESET}"
        elif it.status == "error":
            badge = f"{C_RED}✗{C_RESET}"
        else:
            badge = f"{C_YELLOW}▶{C_RESET}"
        lines.append(f"  {badge} {C_DIM}{it.label[:100]}{C_RESET}")

    lines.append("")
    lines.append(f"{C_GRAY}(q 退出 · 完整事件详情 → logs/watch_{st.sid}.log){C_RESET}")
    return "\n".join(lines)


# ---------- SSE 事件处理 ----------
def handle_event(st: WatchState, ev: dict, logf) -> None:
    st.last_event_ts = time.time()
    etype = ev.get("type", "")
    props = ev.get("properties", {}) or {}

    # 会话过滤（file.edited / server.* 全局事件放行）
    esid = props.get("sessionID")
    if esid and esid != st.sid:
        return
    if not esid and etype not in ("file.edited",) and not etype.startswith("server."):
        return

    # 落盘完整详情（供查细节，不刷屏）
    try:
        logf.write(f"{time.strftime('%H:%M:%S')} {etype} " + json.dumps(ev, ensure_ascii=False)[:3000] + "\n")
        logf.flush()
    except Exception:
        pass

    if etype == "message.updated":
        info = props.get("info") or {}
        if info.get("role") == "assistant":
            st.msg_count += 1
        return

    if etype == "message.part.updated":
        part = props.get("part") or {}
        ptype = part.get("type", "")
        pid = str(part.get("id", ""))
        if pid:
            st._part_types[pid] = ptype
        if ptype == "text":
            st.set_part_text(pid, str(part.get("text", "")))
        elif ptype == "tool":
            handle_tool_part(st, part)
        elif ptype == "reasoning":
            _push_reasoning(st, pid, str(part.get("text", "")))
        return

    if etype == "message.part.delta":
        field = props.get("field", "")
        if field != "text":
            return
        pid = str(props.get("partID", ""))
        part_type = str(props.get("partType", "")) or st._part_types.get(pid, "")
        delta = str(props.get("delta", ""))
        if part_type == "text":
            st.set_part_text(pid, delta, incremental=True)
        elif part_type == "reasoning":
            _push_reasoning(st, pid, st._reasoning_by_part.get(pid, "") + delta)
        return

    if etype == "file.edited":
        f = str(props.get("file", ""))
        if "agent-output" in f and not st._flow_find("agent", f"产物 {f.split('/')[-1]}"):
            st.flow_push(ToolItem("agent", f"产物 {f.split('/')[-1]}", "done"))
        return

    if etype == "session.idle":
        st.done = True
    elif etype == "session.error":
        err = props.get("error") or {}
        if isinstance(err, dict):
            st.error = str(err.get("message", err))[:200]
        else:
            st.error = str(err)[:200]


def _push_reasoning(st: WatchState, part_id: str, text: str) -> None:
    """reasoning 增量聚合：只保留最新一条（防刷屏），替换 flow 里同 part 的旧条目。"""
    if not part_id:
        return
    st._reasoning_by_part[part_id] = text[-4000:]
    # 移除该 part 的旧条目（若有），再追加最新一条
    st.flow = [it for it in st.flow if not (it.kind == "reasoning" and it.label == f"@{part_id}")]
    st.flow_push(ToolItem("reasoning", f"@{part_id}", "done"))
    if len(st.flow) > 40:
        st.flow = st.flow[-40:]


def _bash_label(cmd: str) -> str:
    """bash 命令显示友好化：去掉常见噪音前缀，截断。"""
    c = cmd.strip()
    # 去掉 sleep 轮询噪音：sleep 30; 这类前缀
    c = re.sub(r"^sleep\s+\d+;\s*", "⏳ ", c)
    # 去掉 cd 前缀
    c = re.sub(r"^cd\s+[\w/\\\-.]+\s*&&\s*", "", c)
    return c[:90]


def handle_tool_part(st: WatchState, part: dict) -> None:
    tool = str(part.get("tool", ""))
    call_id = str(part.get("callID", ""))
    state = part.get("state") or {}
    status = str(state.get("status", "")) if isinstance(state, dict) else ""
    input_ = (state.get("input") or {}) if isinstance(state, dict) else {}
    if not isinstance(input_, dict):
        input_ = {}

    if tool == "bash":
        cmd = str(input_.get("command", ""))
        if not cmd:
            return
        label = f"bash: {_bash_label(cmd)}"
        existing = st._flow_find("shell", label)
        if existing:
            existing.status = "done" if status in ("completed", "error") else "running"
            if status == "error":
                existing.status = "error"
        else:
            st.flow_push(ToolItem("shell", label, "running"))
        # 输出摘要：把完成命令的首行输出并入 label
        if status == "completed":
            out = state.get("output") or ""
            if not out and isinstance(state.get("metadata"), dict):
                out = (state.get("metadata") or {}).get("output") or ""
            if isinstance(out, str) and out.strip():
                first = next((l for l in out.strip().split("\n") if l.strip()), "")[:40]
                existing = st._flow_find("shell", label)
                if existing:
                    existing.label = f"{label}  →  {first}"
        return

    if tool == "todowrite":
        # 兜底：模型不打〔stepkey✓〕标记时，用 todowrite 的 todo 完成状态推步骤
        raw = state.get("state") or state.get("input") or {}
        if isinstance(raw, str):
            try:
                raw = json.loads(raw)
            except Exception:
                raw = {}
        todos = raw.get("todos") or []
        for todo in todos if isinstance(todos, list) else []:
            if str(todo.get("status", "")) == "completed":
                step = _match_todo_step(str(todo.get("content", "")))
                if step:
                    st.statuses[step] = "done"
                    if step not in st.steps:
                        st.steps.append(step)
        return

    if tool == "skill":
        name = str(input_.get("name", "algorithm-interactive-builder"))
        label = f"加载 skill: {name}"
        if not st._flow_find("skill", label):
            st.flow_push(ToolItem("skill", label, "done"))
        return

    # read / glob / write / edit 等
    target = tool_target(tool, input_)
    if not target:
        return
    label = f"{tool_label(tool)} {target}"
    if status in ("completed", "error"):
        existing = st._flow_find("agent", label)
        if existing:
            existing.status = "done" if status == "completed" else "error"
        else:
            st.flow_push(ToolItem("agent", label, "done" if status == "completed" else "error"))
    else:
        if not st._flow_find("agent", label):
            st.flow_push(ToolItem("agent", label, "running"))
    # 当前动作提示：写文件最值得看
    if tool == "write" and status not in ("completed", "error"):
        st.running_summary = f"正在写入 {target}…"


# ---------- 主循环 ----------
def main() -> None:
    if len(sys.argv) < 2:
        print("用法: python scripts/tui_watch.py <session_id> [hex_id]")
        sys.exit(1)
    sid = sys.argv[1]
    hex_id = sys.argv[2] if len(sys.argv) > 2 else ""

    pw = open(f".opencode-ou_981335e4d4015fc0777c1770bbf4c86d.password", encoding="utf-8").read().strip()
    auth = httpx.BasicAuth("opencode", pw)

    logs_dir = Path("logs")
    logs_dir.mkdir(exist_ok=True)
    logf = open(logs_dir / f"watch_{sid}.log", "a", encoding="utf-8")

    st = WatchState(sid, hex_id)
    evq: queue.Queue = queue.Queue()
    start_ts = time.time()

    # 启动回放：拉最近 20 条消息填充工具流/步骤状态，不依赖连接后的新事件
    try:
        r = httpx.get(f"http://127.0.0.1:{PORT}/session/{sid}/message", params={"limit": 20},
                      auth=auth, timeout=10, trust_env=False)
        for m in r.json():
            for p in (m.get("parts", []) or []):
                if p.get("type") == "tool":
                    handle_tool_part(st, p)
                elif p.get("type") == "reasoning":
                    _push_reasoning(st, str(p.get("id", "")), str(p.get("text", "")))
                elif p.get("type") == "text":
                    st.set_part_text(str(p.get("id", "")), str(p.get("text", "")))
            st.msg_count += 1
        # 回放的是历史命令，全部已完成；新事件到达时会重新标 running
        for it in st.flow:
            if it.kind == "shell" and it.status == "running":
                it.status = "done"
    except Exception:
        pass

    def sse_reader() -> None:
        try:
            with httpx.stream("GET", f"http://127.0.0.1:{PORT}/event", auth=auth,
                              timeout=None, trust_env=False) as resp:
                for line in resp.iter_lines():
                    if not line.startswith("data:"):
                        continue
                    try:
                        ev = json.loads(line[5:])
                    except Exception:
                        continue
                    evq.put(ev)
        except Exception as exc:
            evq.put({"type": "server.error", "properties": {"message": str(exc)}})

    t = threading.Thread(target=sse_reader, daemon=True)
    t.start()

    # 周期性刷新 tokens
    last_token_ts = 0.0

    # Windows 非阻塞键盘（q 退出）
    def kbhit_q() -> bool:
        try:
            import msvcrt
            while msvcrt.kbhit():
                ch = msvcrt.getch()
                if ch in (b"q", b"Q"):
                    return True
        except ImportError:
            pass
        return False

    try:
        while True:
            # 收事件
            got = False
            try:
                while True:
                    ev = evq.get_nowait()
                    handle_event(st, ev, logf)
                    got = True
            except queue.Empty:
                pass
            # 周期性刷 tokens
            if time.time() - last_token_ts > 8:
                last_token_ts = time.time()
                try:
                    r = httpx.get(f"http://127.0.0.1:{PORT}/session/{sid}", auth=auth,
                                  timeout=5, trust_env=False)
                    s = r.json()
                    toks = s.get("tokens") or {}
                    st.tokens_in = toks.get("input", 0)
                    st.tokens_out = toks.get("output", 0)
                except Exception:
                    pass
            # 重绘（节流 0.15s，防 delta 刷屏）
            if got and time.time() - st.last_render_ts > 0.15:
                st.last_render_ts = time.time()
                print(f"\x1b[H\x1b[2J\x1b[?25l" + render(st, start_ts) + C_RESET, flush=True)
            if kbhit_q():
                break
            if st.done or st.error:
                print(f"\x1b[H\x1b[2J" + render(st, start_ts) + C_RESET, flush=True)
                print(f"\n{C_GREEN}会话结束（session.idle）{C_RESET}" if st.done
                      else f"\n{C_RED}会话失败: {st.error}{C_RESET}")
                break
            time.sleep(0.1)
    except KeyboardInterrupt:
        pass
    finally:
        print("\x1b[?25h", end="", flush=True)
        logf.close()


if __name__ == "__main__":
    main()
