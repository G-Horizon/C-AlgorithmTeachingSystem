"""飞书群内 @机器人 提需闭环：长连接订阅群消息 → 识别 @机器人 → 意图解析 → 触发生成 → 卡片回复。

链路：lark-oapi WebSocket 长连接订阅 `im.message.receive_v1`（本机/手机局域网无公网，
不能用 webhook）→ `_on_message` 过滤 @机器人 文本消息 → 关键词意图解析（video / solve /
elicit）→ 调用 `app.agent.manager.start_generation` 触发生成 → 发送"开始生成"卡片。
飞书只做通道，AI 推理留在本项目 opencode + 大模型后端（架构分界见 docs/飞书集成方案.md）。

权限前置（必须在飞书开发者后台完成，否则长连接起不来 / 无法识别 @机器人）：
- 「事件与回调」→「事件订阅」开通 `im.message.receive_v1`（接收消息）
- 订阅方式选**「长连接」**（本机/局域网无公网，webhook 不可用）
- 「权限管理」开通：`im:message`（机器人发消息/回复卡片）、`im:bot:readonly`（可选，
  读取机器人 union_id 用于 @提及 识别，读不到时回退名字匹配）、`contact:user.id:readonly`
  （读取发送者 open_id / union_id）
- 把机器人拉进教研群（群设置添加应用机器人，或在群里 @机器人 触发加群）

对外入口只有 `ensure_running()`（幂等），由集成层（main.py startup）统一挂接。
长连接异常一律吞掉并记日志，绝不让异常杀掉 daemon 线程或拖垮主流程。
"""
from __future__ import annotations

import json
import logging
import re
import secrets
import threading
import time
from dataclasses import dataclass, field
from typing import Any

from .client import _env_local_value, client

_log = logging.getLogger("feishu.events")
_log.setLevel(logging.INFO)
if not _log.handlers:
    _h = logging.StreamHandler()
    _h.setFormatter(logging.Formatter("[feishu] %(levelname)s %(message)s"))
    _log.addHandler(_h)

# ---- 意图解析（优先级：video > solve > elicit） ----
_INTENT_KEYWORDS: dict[str, tuple[str, ...]] = {
    "video": ("视频", "动画", "渲染"),
    "solve": ("互动", "练习", "习题", "题目", "求解"),
    "elicit": ("提需", "设计", "规划", "需求", "教案", "课件"),
}
_MODE_LABELS = {"video": "视频生成", "solve": "习题求解", "elicit": "教研提需"}

# 三种模式的阶段标记序列（与 frontend/src/agentPrompt.ts 的步骤契约一致）
_STEP_SEQUENCES: dict[str, tuple[str, ...]] = {
    "video": ("elicit", "design-doc", "skeleton-match", "produce", "render", "verify"),
    "solve": ("analyze", "solve", "design", "produce", "verify"),
    "elicit": ("elicit", "design-doc", "spec-match", "produce", "verify"),
}

# ---- 群聊需求追问状态机（IP-05 追问增强：AI 不自问自答，真问用户） ----
# 链路：@机器人 收到需求 → 建追问会话（AI 一次只问一个问题）→ 用户逐轮回答 →
#      用户说"开始生成/够了"或达上限 → 带全部 Q/A 历史进入正式生成（六步契约不变）。
# 契约复刻前端 agentPrompt.ts 的 brainstorm：〔question〕…〔/question〕 包问题、
# 〔option〕…〔/option〕 包选项（≤20 字、≤4 个、可缺闭合标记）。

_MAX_ELICIT_ROUNDS = 10          # 追问轮数上限（防 AI 死循环追问，达上限自动收敛）
_ELICIT_TIMEOUT_S = 30 * 60      # 30 分钟无活动惰性超时清理（无定时线程）
_ANSWER_SIGNAL_RE = re.compile(r"开始生成|开始吧|够了|就这样|可以了|没问题|开工")
_CANCEL_RE = re.compile(r"取消|不要了|算了|重新(提|来)")
_QUESTION_RE = re.compile(r"〔question〕([\s\S]*?)(?=〔/question〕|〔option〕|$)")
_OPTION_RE = re.compile(r"〔option〕([\s\S]*?)(?=〔/option〕|〔/question〕|〔option〕|$)")
# ---- 设计决策门（design-doc 后 AI 停下等老师确认） ----
# AI 在 design-doc✓ 后输出 〔design-review〕...〔/design-review〕（方案摘要）并停止；
# 后端解析内容发"设计待确认"卡片，老师回复「继续/确认」→ 放行，或回复修改意见 → 重走设计。
_GATE_REVIEW_RE = re.compile(r"〔design-review〕([\s\S]*?)(?=〔/design-review〕|$)")
# 确认信号：整条消息完全等于确认词才算确认（"可以，但镜头…"这类是修改意见，不进确认）
_GATE_CONFIRM_RE = re.compile(r"^(继续|继续生产|确认|确定|同意|没问题|就这样|就按|按这个|可以|好|行|没错|OK|Ok|ok)$")


@dataclass
class _ElicitState:
    """一个群的进行中追问会话状态。"""
    chat_key: str            # "group:<chat_id>" / "p2p:<open_id>" —— 路由键
    username: str            # 发起者（产物目录归属；群内他人回答不改变归属）
    session_id: str
    hex_id: str
    mode: str                # video/solve/elicit
    requirement: str
    directory: str
    receiver: tuple[str, str]  # (receive_id_type, receive_id) 卡片回发
    qa: list[dict] = field(default_factory=list)  # [{"question":..., "answer":...}]
    last_question: str = ""
    options: list[str] = field(default_factory=list)
    waiting: bool = False    # True = AI 问完在等回答
    rounds: int = 0
    created_at: float = field(default_factory=time.time)
    last_activity: float = field(default_factory=time.time)
    hint_at: float = 0.0     # "正在整理问题"提示卡限频时间戳


_ELICIT_LOCK = threading.Lock()
_pending: dict[str, _ElicitState] = {}    # chat_key -> 追问状态
_pending_by_sid: dict[str, str] = {}      # session_id -> chat_key（idle hook 反查）


@dataclass
class _GateState:
    """一个群的进行中"设计决策门"状态（design-doc 完成后等老师确认）。

    由 _begin_formal_generation 登记（带 gate 契约的正式生成 prompt 发出去后），
    agent.py 在 generate idle 检测到 〔design-review〕 → _on_design_gate_idle 发决策卡；
    老师回复确认/修改意见后进入下一轮生成，此时状态删除。
    """
    chat_key: str            # "group:<chat_id>" / "p2p:<open_id>" —— 路由键
    username: str
    session_id: str
    hex_id: str
    mode: str
    requirement: str
    directory: str
    receiver: tuple[str, str]
    waiting: bool = False    # True = AI 输出方案摘要后在等老师确认
    last_summary: str = ""   # 最近一轮 〔design-review〕 内容（决策卡正文）
    last_activity: float = field(default_factory=time.time)


_gate_by_chat: dict[str, _GateState] = {}  # chat_key -> 设计决策门状态
_gate_by_sid: dict[str, str] = {}          # session_id -> chat_key（idle hook 反查）

# ---- 长连接线程幂等控制 ----
_start_lock = threading.Lock()
_started = False
_ws_client: Any = None  # 持有引用，防止被 GC 后断连

# 消息去重（长连接至少一次语义 + 断线重连可能重投）
_dedup_lock = threading.Lock()
_recent_message_ids: set[str] = set()
_DEDUP_MAX = 512

# 机器人自身信息缓存（惰性获取，失败回退宽松匹配）
_bot_info_cache: dict[str, str] = {}
_MENTION_KEY_RE = re.compile(r"@_user_\d+")
_WHITESPACE_RE = re.compile(r"\s+")


def parse_intent(text: str) -> str:
    """按关键词把需求文本归类为 video / solve / elicit（默认 elicit）。

    匹配顺序即优先级：视频 > 互动/习题 > 教研提需。
    """
    for mode, keywords in _INTENT_KEYWORDS.items():
        if any(kw in text for kw in keywords):
            return mode
    return "elicit"


def ensure_running() -> None:
    """幂等启动飞书长连接订阅线程（daemon）。client.enabled 为 False 时静默跳过。

    main.py startup 挂接示例（一行）：
        from app.feishu import events as feishu_events
        feishu_events.ensure_running()
    """
    global _started
    if not client.enabled:
        _log.info("飞书未配置（FEISHU_APP_ID/FEISHU_APP_SECRET 缺失），跳过 @机器人 长连接")
        return
    with _start_lock:
        if _started:
            return
        _started = True
        thread = threading.Thread(target=_ws_loop, name="feishu-ws", daemon=True)
        thread.start()


def _ws_loop() -> None:
    """daemon 线程主体：构造 lark-oapi WS 客户端并阻塞运行，异常退避重试。"""
    while True:
        try:
            _start_ws_client()
            _log.warning("飞书长连接正常退出（不应发生），5 秒后重建")
        except Exception as exc:
            _log.error("飞书长连接异常，5 秒后重连: %s", exc)
        time.sleep(5)


def _start_ws_client() -> None:
    """惰性 import lark-oapi（未安装时模块可照常 import），构造并阻塞启动长连接。

    lark-oapi 1.7.2 的 WebSocket 客户端是 `lark_oapi.ws.Client`（注意不是老版本文档里
    `client.ws` 那种挂在 Client 上的属性）。start() 内部自带断线自动重连 + 心跳 ack。
    """
    global _ws_client
    from lark_oapi.core.enum import LogLevel
    from lark_oapi.event.dispatcher_handler import EventDispatcherHandler
    from lark_oapi.ws import Client as WsClient

    app_id = _env_local_value("FEISHU_APP_ID")
    app_secret = _env_local_value("FEISHU_APP_SECRET")
    if not app_id or not app_secret:
        raise RuntimeError("FEISHU_APP_ID/FEISHU_APP_SECRET 缺失")

    handler = (
        EventDispatcherHandler.builder("", "", LogLevel.ERROR)
        .register_p2_im_message_receive_v1(_on_message)
        .build()
    )
    _ws_client = WsClient(
        app_id=app_id,
        app_secret=app_secret,
        event_handler=handler,
        log_level=LogLevel.ERROR,
    )
    _log.info("飞书长连接启动（im.message.receive_v1，长连接模式）")
    _ws_client.start()  # 阻塞；SDK 内部自动重连


# ---------- 事件处理 ----------

def _on_message(data: Any) -> None:
    """lark-oapi 事件处理器：类型为 P2ImMessageReceiveV1。异常绝不外抛（防杀长连接）。"""
    try:
        _handle_message_event(data)
    except Exception as exc:
        _log.error("处理飞书消息事件异常: %s", exc, exc_info=True)


def _handle_message_event(data: Any) -> None:
    event = getattr(data, "event", None)
    if event is None:
        return
    message = getattr(event, "message", None)
    sender = getattr(event, "sender", None)
    if message is None or sender is None:
        return
    if getattr(message, "message_type", "") != "text":
        return
    chat_type = getattr(message, "chat_type", "") or ""
    if chat_type not in ("group", "p2p"):
        return
    sender_id = getattr(getattr(sender, "sender_id", None), "open_id", "") or ""
    _log.info("收到飞书消息 chat=%s msg=%s sender=%s text=%r",
              chat_type, getattr(message, "message_id", ""), sender_id,
              _extract_requirement(message)[:60])

    # 幂等去重（长连接至少一次语义，断线重连可能重投）
    msg_id = getattr(message, "message_id", "") or ""
    if msg_id:
        with _dedup_lock:
            if msg_id in _recent_message_ids:
                return
            _recent_message_ids.add(msg_id)
            if len(_recent_message_ids) > _DEDUP_MAX:
                _recent_message_ids.clear()

    if not _is_mention_bot(event):
        return
    requirement = _extract_requirement(message)
    if not requirement:
        return
    mode = parse_intent(requirement)
    _log.info("收到提需 mode=%s chat_type=%s msg=%s text=%r",
              mode, chat_type, msg_id, requirement[:80])
    # 需求追问状态机路由：先问用户 → 逐轮回答 → "开始生成"才正式生成。
    # 不直接触发生成（AI 自问自答已废除，见 _route_elicitation）。
    _cleanup_stale_elicits()
    _route_elicitation(event, requirement, mode)


def _is_mention_bot(event: Any) -> bool:
    """识别消息是否 @了机器人。

    - 私聊（p2p）消息直接当提需（机器人收到的私聊默认就是找它）；
    - 群聊看 mentions：任一 mention 命中机器人 open_id/union_id，或 name 含"算法" /
      与机器人名相同；以上都不中但群消息有 @ 提及（mentions 非空）也按找机器人处理
      （教研提需场景群里 @人 即提需，误触发概率低）。
    """
    message = getattr(event, "message", None)
    sender = getattr(event, "sender", None)
    if message is None:
        return False
    chat_type = getattr(message, "chat_type", "") or ""

    # 过滤机器人自己发的消息（防御性，正常不会收到）
    bot = _bot_info()
    bot_open = bot.get("open_id", "")
    sender_id = getattr(sender, "sender_id", None)
    if bot_open and sender_id and getattr(sender_id, "open_id", "") == bot_open:
        return False

    if chat_type == "p2p":
        return True
    mentions = getattr(message, "mentions", None) or []
    if not mentions:
        return False
    bot_name = bot.get("name", "")
    for m in mentions:
        name = getattr(m, "name", "") or ""
        if name and ("算法" in name or (bot_name and name == bot_name)):
            return True
        mid = getattr(m, "id", None)
        if mid and bot_open:
            for attr in ("open_id", "union_id", "user_id"):
                if getattr(mid, attr, "") == bot_open:
                    return True
    # 宽松兜底：群消息有 @ 提及即按找机器人处理
    return True


def _extract_requirement(message: Any) -> str:
    """text 消息 content 是 JSON 字符串 {"text": "..."}，去掉 @_user_x 提及占位符取需求文本。"""
    try:
        content = json.loads(getattr(message, "content", "") or "{}")
    except (ValueError, TypeError):
        return ""
    text = str(content.get("text") or "").strip()
    text = _MENTION_KEY_RE.sub(" ", text).strip()
    text = _WHITESPACE_RE.sub(" ", text).strip()
    return text


# 机器人自身信息缓存（惰性获取，失败回退宽松匹配）
_bot_info_cache: dict[str, str] = {}


def _bot_info() -> dict[str, str]:
    """读取机器人自身 open_id / app_name（缓存）。

    注意：/open-apis/bot/v3/info 返回结构是顶层 `bot` 字段（不是 `data`），
    且只有 open_id 没有 union_id——@识别用 open_id 精确匹配。
    """
    global _bot_info_cache
    if _bot_info_cache:
        return _bot_info_cache
    if not client.enabled:
        return {}
    try:
        resp = client.request("GET", "/open-apis/bot/v3/info")
        bot = resp.get("bot") or {}
        _bot_info_cache = {
            "open_id": str(bot.get("open_id") or "").strip(),
            "name": str(bot.get("app_name") or "").strip(),
        }
    except Exception as exc:
        _log.warning("获取机器人信息失败（@识别回退宽松匹配）: %s", exc)
        _bot_info_cache = {}
    return _bot_info_cache


# ---------- 群聊需求追问状态机（IP-05 追问增强） ----------

def _chat_key_and_receiver(event: Any) -> tuple[str, tuple[str, str], str]:
    """从事件提取 (chat_key, receiver, open_id)。"""
    sender = getattr(event, "sender", None)
    sender_id = getattr(sender, "sender_id", None)
    open_id = getattr(sender_id, "open_id", "") if sender_id else ""
    union_id = getattr(sender_id, "union_id", "") if sender_id else ""
    user_key = open_id or union_id or "feishu"
    message = getattr(event, "message", None)
    chat_type = getattr(message, "chat_type", "") or ""
    if chat_type == "group":
        chat_id = getattr(message, "chat_id", "") or ""
        return f"group:{chat_id}", ("chat_id", chat_id), user_key
    return f"p2p:{open_id}", ("open_id", open_id), user_key


def _route_elicitation(event: Any, requirement: str, mode: str) -> None:
    """消息路由：无 pending → 新需求建追问会话；有 pending → 回答/收敛/取消；
    设计决策门进行中（design-doc 后等老师确认）→ 确认/修改意见优先于一切追问路由。"""
    from app.agent import _safe_username  # 惰性，避免循环导入

    chat_key, receiver, user_key = _chat_key_and_receiver(event)
    username = _safe_username(user_key)
    with _ELICIT_LOCK:
        st = _pending.get(chat_key)
        gs = _gate_by_chat.get(chat_key)
    if gs is not None:
        # 设计决策门进行中（同一 chat 不可能同时有追问 pending：门在建时 pending 已清）
        if _CANCEL_RE.search(requirement):
            _cancel_gate(gs)
        else:
            _handle_gate_reply(gs, requirement)
        return
    if st is None:
        if _CANCEL_RE.search(requirement):
            # 无进行中追问却说"取消/重新提"：多半是回复过期卡片，避免误建成新需求
            _send_error_card(receiver, "当前没有进行中的追问～ 直接 @我 发新需求即可")
            return
        _begin_elicitation(chat_key, username, requirement, mode, receiver)
        return
    if _CANCEL_RE.search(requirement):
        # 取消优先：AI 组织问题期间也要能取消（否则用户要等 10~60s）
        _cancel_elicitation(st)
        return
    if not st.waiting:
        # AI 正在组织问题（首轮跑批/回答轮已提交）：限频提示，不重复建会话
        _send_thinking_card(st)
        return
    if _ANSWER_SIGNAL_RE.search(requirement):
        _begin_formal_generation(st, reason="signal")
        return
    _handle_elicit_answer(st, requirement)


def _begin_elicitation(chat_key: str, username: str, requirement: str, mode: str,
                       receiver: tuple[str, str]) -> None:
    """新需求：建追问会话（phase=elicit，AI 只问一个问题）→ 登记 pending → 回执卡片。"""
    from app.agent import manager  # 惰性，避免循环导入

    hex_id = f"{int(time.time() * 1000):08x}" + secrets.token_hex(4)
    directory = f"frontend/src/agent-output/{username}/{hex_id}"
    prompt = _build_elicit_init_prompt(requirement, directory)
    try:
        result = manager.start_generation(username, prompt, directory=directory,
                                          hex_id=hex_id, phase="elicit")
        session_id = (result or {}).get("session_id")
    except Exception as exc:
        _log.warning("创建追问会话失败: %s", exc)
        _send_error_card(receiver, "创建追问会话失败，请稍后再试")
        return
    if not session_id:
        _send_error_card(receiver, "创建追问会话失败，请稍后再试")
        return
    manager.record_run(username, hex_id, mode, title="", status="generating",
                       stage="追问中", session_id=session_id, receiver=receiver)
    # 追问 idle 钩子注册到该用户 AgentManager（幂等覆盖；agent.py 不 import events）
    manager.set_elicit_idle_hook(username, _on_elicit_idle)
    st = _ElicitState(
        chat_key=chat_key, username=username, session_id=session_id, hex_id=hex_id,
        mode=mode, requirement=requirement, directory=directory, receiver=receiver,
    )
    with _ELICIT_LOCK:
        _pending[chat_key] = st
        _pending_by_sid[session_id] = chat_key
    _log.info("追问会话已建 hex=%s mode=%s session=%s", hex_id, mode, session_id)
    try:
        from . import im
        im.send_card(receiver[0], receiver[1], im.received_card(requirement, mode, hex_id))
    except Exception:
        pass


def _handle_elicit_answer(st: _ElicitState, raw: str) -> None:
    """用户回答：数字选项映射 → 记 qa → 达上限收敛，否则继续追问。"""
    from app.agent import manager  # 惰性

    text = raw.strip()
    # 选项编号映射：用户回 "1" → 替换成选项文本（避免复制粘贴）
    if st.options and text.isdigit() and 1 <= int(text) <= len(st.options):
        text = st.options[int(text) - 1]
    st.qa.append({"question": st.last_question, "answer": text})
    st.rounds += 1
    st.waiting = False
    st.last_activity = time.time()
    _log.info("追问回答 hex=%s round=%d answer=%r", st.hex_id, st.rounds, text[:50])
    if st.rounds >= _MAX_ELICIT_ROUNDS:
        _begin_formal_generation(st, reason="max_rounds")
        return
    try:
        manager.send_message(st.username, st.session_id,
                             _build_elicit_answer_prompt(text), phase="elicit")
    except Exception as exc:
        _log.warning("追问回答发送失败: %s", exc)
        _send_error_card(st.receiver, "发送回答失败，请重试")


def _begin_formal_generation(st: _ElicitState, reason: str) -> None:
    """追问收敛：复用同一会话发正式生成 prompt（带全部 Q/A 历史 + 设计决策门契约）→ 清 pending。

    正式生成 prompt 带 design-gate 契约：AI 完成 design-doc 后输出 〔design-review〕
    方案摘要并停下等老师确认（用户可参与设计决策）；确认后继续后续生产。
    """
    from app.agent import manager  # 惰性

    prompt = _build_elicit_generate_prompt(st.requirement, st.qa, st.mode, st.directory, gate=True)
    # 先登记设计决策门（gate 契约发出后，watcher 可能在 send_message 返回前就 idle）
    manager.set_design_gate_idle_hook(st.username, _on_design_gate_idle)
    gs = _GateState(
        chat_key=st.chat_key, username=st.username, session_id=st.session_id,
        hex_id=st.hex_id, mode=st.mode, requirement=st.requirement,
        directory=st.directory, receiver=st.receiver,
    )
    with _ELICIT_LOCK:
        _gate_by_chat[st.chat_key] = gs
        _gate_by_sid[st.session_id] = st.chat_key
    try:
        manager.send_message(st.username, st.session_id, prompt, phase="generate", gate=True)
    except Exception as exc:
        _log.warning("正式生成启动失败: %s", exc)
        with _ELICIT_LOCK:
            _gate_by_chat.pop(st.chat_key, None)
            _gate_by_sid.pop(st.session_id, None)
        _send_error_card(st.receiver, "开始生成失败，请重试")
        return
    manager.record_run(st.username, st.hex_id, st.mode, title="", status="generating",
                       session_id=st.session_id, receiver=st.receiver)
    with _ELICIT_LOCK:
        _pending.pop(st.chat_key, None)
        _pending_by_sid.pop(st.session_id, None)
    reason_txt = "已达追问上限，自动开始生成 🚀" if reason == "max_rounds" else "信息已够，开工！"
    _send_start_card(st.receiver[0], st.receiver[1], st.requirement, st.mode, st.hex_id,
                     extra_line=reason_txt)
    _log.info("追问收敛进正式生成 hex=%s reason=%s rounds=%d", st.hex_id, reason, st.rounds)


def _cancel_elicitation(st: _ElicitState) -> None:
    """用户取消：清理 pending + 确认卡片。"""
    with _ELICIT_LOCK:
        _pending.pop(st.chat_key, None)
        _pending_by_sid.pop(st.session_id, None)
    try:
        from . import im
        im.send_card(st.receiver[0], st.receiver[1],
                     im.cancel_card(st.requirement, st.mode, st.hex_id))
    except Exception:
        pass
    _log.info("追问已取消 hex=%s", st.hex_id)


def _on_elicit_idle(session_id: str, round_text: str, error: bool = False) -> None:
    """agent.py 追问轮 idle 回调：解析 AI 本轮问题 → 发问题卡片（waiting=True）。

    由 AgentManager 后台 watcher 在 elicit 阶段会话 idle 时调用；error 表示追问轮失败。
    """
    with _ELICIT_LOCK:
        chat_key = _pending_by_sid.get(session_id, "")
        st = _pending.get(chat_key)
    if st is None:
        return  # 已收敛/已清理（竞态兜底）
    if error:
        with _ELICIT_LOCK:
            _pending.pop(st.chat_key, None)
            _pending_by_sid.pop(session_id, None)
        _send_error_card(st.receiver, "追问中断（会话出错），请重新 @机器人 提需求")
        return
    if st.waiting:
        return  # idle 重放 → 幂等
    question, options = _parse_question(round_text)
    st.waiting = True
    st.last_question = question
    st.options = options
    st.last_activity = time.time()
    _send_question_card(st, question, options)


# ---------- 设计决策门（design-doc 后 AI 停下等老师确认） ----------

def _on_design_gate_idle(session_id: str, gate_text: str) -> None:
    """agent.py 设计决策门 idle 回调：AI 输出 〔design-review〕 方案摘要后停下 → 发决策卡。

    agent.py 已做一次性拦截（gate pending 已清），这里用 _gate_by_sid 反查 + waiting
    幂等兜底（idle 重放 / 竞态），解析不到摘要时透传原文截断 200 字。
    """
    with _ELICIT_LOCK:
        chat_key = _gate_by_sid.get(session_id, "")
        gs = _gate_by_chat.get(chat_key) if chat_key else None
    if gs is None:
        return  # 已确认/已清理（竞态兜底）
    if gs.waiting:
        return  # idle 重放 → 幂等
    m = _GATE_REVIEW_RE.search(gate_text or "")
    summary = m.group(1).strip() if m else ""
    if not summary:
        summary = (gate_text or "").strip()[:200]
    gs.waiting = True
    gs.last_summary = summary
    gs.last_activity = time.time()
    try:
        from . import im
        im.send_card(gs.receiver[0], gs.receiver[1],
                     im.decision_card(gs.hex_id, gs.mode, summary, gs.requirement))
        _log.info("设计决策卡已发 hex=%s 摘要=%r", gs.hex_id, summary[:40])
    except Exception as exc:
        _log.warning("设计决策卡发送失败: %s", exc)


def _handle_gate_reply(gs: _GateState, raw: str) -> None:
    """老师对设计方案的回复：确认词 → 放行后续生产；其他文本 → 作为修改意见重走设计门。"""
    from app.agent import manager  # 惰性

    text = raw.strip()
    gs.waiting = False
    gs.last_activity = time.time()
    if _GATE_CONFIRM_RE.fullmatch(text):
        try:
            manager.send_message(gs.username, gs.session_id,
                                 _build_gate_continue_prompt(), phase="generate")
        except Exception as exc:
            _log.warning("设计确认发送失败: %s", exc)
            _send_error_card(gs.receiver, "确认发送失败，请重试")
            return
        with _ELICIT_LOCK:
            _gate_by_chat.pop(gs.chat_key, None)
            _gate_by_sid.pop(gs.session_id, None)
        _log.info("设计已确认，继续生产 hex=%s", gs.hex_id)
        try:
            from . import im
            im.send_card(gs.receiver[0], gs.receiver[1],
                         im._card("green", "已确认", ["方案已确认，继续后续生产 🚀"]))
        except Exception:
            pass
        return
    # 修改意见：重发带 gate 契约的修订 prompt（gate=True 重新武装门）
    try:
        manager.send_message(gs.username, gs.session_id,
                             _build_gate_modify_prompt(text), phase="generate", gate=True)
    except Exception as exc:
        _log.warning("修改意见发送失败: %s", exc)
        _send_error_card(gs.receiver, "修改意见发送失败，请重试")
        return
    _log.info("设计修改意见已发 hex=%s 意见=%r", gs.hex_id, text[:50])
    try:
        from . import im
        im.send_card(gs.receiver[0], gs.receiver[1],
                     im._card("amber", "修改意见已收到",
                              ["正在按意见修订设计方案，完成后会再次发给你确认 📐"]))
    except Exception:
        pass


def _cancel_gate(gs: _GateState) -> None:
    """设计决策门取消：清状态 + 取消 serve 会话（运行记录回写 error，不发完成卡片）。"""
    from app.agent import manager  # 惰性

    with _ELICIT_LOCK:
        _gate_by_chat.pop(gs.chat_key, None)
        _gate_by_sid.pop(gs.session_id, None)
    manager.cancel_session(gs.username, gs.session_id)
    try:
        from . import im
        im.send_card(gs.receiver[0], gs.receiver[1],
                     im._card("grey", "已取消", ["本次生成已取消。随时重新 @我 提新需求 🙌"]))
    except Exception:
        pass
    _log.info("设计决策门已取消 hex=%s", gs.hex_id)


def _parse_question(round_text: str) -> tuple[str, list[str]]:
    """从 AI 本轮文本解析问题与选项（照抄前端 extractBrainstormOptions/stripBrainstormMarkers）。

    返回 (question_text, options)；解析失败时透传原文截断 200 字（AI 不守契约兜底）。
    """
    text = (round_text or "").strip()
    if not text:
        return "（Agent 没有输出问题，请说『重新提』或直接描述你的需求）", []
    qm = _QUESTION_RE.search(text)
    options = [m.group(1).strip() for m in _OPTION_RE.finditer(text) if m.group(1).strip()]
    if qm:
        question = qm.group(1).strip()
        # 剥掉嵌在 question 里的 option 段
        for om in _OPTION_RE.finditer(qm.group(1)):
            question = question.replace(om.group(0), "")
        return question.strip() or text[:200], options
    return text[:200], options


def _send_question_card(st: _ElicitState, question: str, options: list[str]) -> None:
    """把 AI 的问题发成卡片（第 N 轮，编号选项 + 回复提示）。"""
    try:
        from . import im
        im.send_card(st.receiver[0], st.receiver[1],
                     im.question_card(st.hex_id, st.mode, st.rounds + 1,
                                      question, options, st.requirement))
        _log.info("问题卡片已发 hex=%s round=%d options=%d", st.hex_id, st.rounds + 1, len(options))
    except Exception as exc:
        _log.warning("问题卡片发送失败: %s", exc)


def _send_thinking_card(st: _ElicitState) -> None:
    """AI 正在组织问题时的限频提示卡（30s 内不重复发）。"""
    now = time.time()
    if now - st.hint_at < 30:
        return
    st.hint_at = now
    try:
        from . import im
        im.send_card(st.receiver[0], st.receiver[1], im.thinking_card(st.hex_id, st.mode))
    except Exception:
        pass


def _send_error_card(receiver: tuple[str, str], msg: str) -> None:
    try:
        from . import im
        im.send_card(receiver[0], receiver[1], im.error_card(msg))
    except Exception:
        pass


def _cleanup_stale_elicits() -> None:
    """惰性清理超时追问/设计决策门（30 分钟无活动）。无定时线程，每次消息进入时扫描。"""
    now = time.time()
    stale = [k for k, st in _pending.items() if now - st.last_activity > _ELICIT_TIMEOUT_S]
    stale_gates = [k for k, gs in _gate_by_chat.items() if now - gs.last_activity > _ELICIT_TIMEOUT_S]
    if not stale and not stale_gates:
        return
    with _ELICIT_LOCK:
        for k in stale:
            st = _pending.pop(k, None)
            if st:
                _pending_by_sid.pop(st.session_id, None)
                _log.info("追问超时清理 chat=%s hex=%s", k, st.hex_id)
        for k in stale_gates:
            gs = _gate_by_chat.pop(k, None)
            if gs:
                _gate_by_sid.pop(gs.session_id, None)
                _log.info("设计决策门超时清理 chat=%s hex=%s", k, gs.hex_id)


def _send_start_card(receive_id_type: str, receive_id: str, requirement: str, mode: str,
                     hex_id: str, extra_line: str = "") -> None:
    """复用 im.py 的 send_card 发"开始生成"回复卡片（惰性 import，im.py 由并行任务提供）。"""
    if not receive_id:
        _log.warning("发送开始生成卡片跳过：receive_id 为空 (%s)", receive_id_type)
        return
    try:
        from . import im
        resp = im.send_card(receive_id_type, receive_id, _start_card(requirement, mode, hex_id, extra_line))
        if resp.get("ok"):
            _log.info("开始生成卡片已发送 hex=%s %s=%s", hex_id, receive_id_type, receive_id)
        else:
            _log.warning("开始生成卡片发送失败 hex=%s resp=%s", hex_id, resp)
    except Exception as exc:
        _log.warning("发送开始生成卡片失败: %s", exc, exc_info=True)


def _start_card(requirement: str, mode: str, hex_id: str, extra_line: str = "") -> dict:
    """"开始生成"回复卡片（JSON2.0）：需求/模式/编号/步骤序列/预计时长。"""
    sequence = " → ".join(_STEP_SEQUENCES.get(mode, ()))
    elements = [
        {"tag": "div", "text": {"tag": "lark_md", "content": f"**需求**：{requirement}"}},
        {"tag": "div", "text": {"tag": "lark_md", "content": f"**模式**：{_MODE_LABELS.get(mode, mode)} · 编号 `{hex_id}`"}},
        {"tag": "div", "text": {"tag": "lark_md", "content": f"**流程**：{sequence}"}},
        {"tag": "div", "text": {"tag": "lark_md", "content": "生成中会逐步推送进度，完成后通知你 🎬"}},
    ]
    if extra_line:
        elements.insert(3, {"tag": "div", "text": {"tag": "lark_md", "content": f"{extra_line}"}})
    return {
        "schema": "2.0",
        "config": {"wide_screen_mode": True},
        "header": {
            "template": "blue",
            "title": {"tag": "plain_text", "content": "已收到需求，开始生成"},
        },
        "body": {"elements": elements},
    }


# ---------- prompt 构造（简化复刻 frontend/src/agentPrompt.ts，后端单发版） ----------

def _prompt_common(mode: str, requirement: str, directory: str, role: str, method: str,
                   extra_hints: list[str], qa_record: list[dict] | None = None,
                   design_gate: bool = False) -> str:
    sequence = " → ".join(f"〔{s}〕" for s in _STEP_SEQUENCES[mode])
    lines = [
        role,
        "",
        "## 目标",
        "需求（已由群内追问细化，问答记录见下，直接采用不要重问）：" if qa_record
        else "需求（可能模糊，由你在 elicit/analyze 步自问自答细化）：",
        "---需求开始---",
        requirement,
        "---需求结束---",
    ]
    if qa_record:
        lines += ["", "## 追问记录（老师逐轮确认的内容，全部采用）"]
        for i, item in enumerate(qa_record, 1):
            q = str(item.get("question", "")).strip()
            a = str(item.get("answer", "")).strip()
            lines.append(f"- 第 {i} 轮 问：{q or '（无）'} → 答：{a or '（无）'}")
    lines += [
        "",
        "## 方法",
        method,
        "",
        "## 阶段标记契约（必须遵守）",
        "前端会按你输出的阶段标记实时显示当前步骤。因此必须严格遵守：",
    ]
    if qa_record:
        lines.append(
            "1. 第一阶段 elicit 已在群内完成：先输出 〔elicit〕 + 1~2 句追问总结"
            "（问了几轮、确认了什么，面向教研/学生，不展示内部思考细节）→ 〔elicit✓〕 → 再进入下一阶段。"
        )
    lines.append(
        "2. 后续每个阶段：先单独输出本阶段开始标记 〔stepkey〕 + 1~3 句面向教研/学生的摘要"
        "（做了什么、结论是什么）→ 执行本阶段工作 → 输出 〔stepkey✓〕 + 结论 → 才进入下一阶段。"
    )
    lines += [
        "3. 不要跳步、不要提前打印后续阶段的标记。一次只出现一个阶段的标记。",
        f"4. 阶段序列（依次）：{sequence}",
        "5. 速度：用 glob/grep 快速定位关键信息，不要反复读大文件。",
        "",
        "## 硬约束",
    ]
    if design_gate:
        lines = lines[:-2] + [
            "",
            "## 设计决策门（必须遵守，老师会审核你的方案）",
            "1. **完成 design-doc 阶段**（输出 〔design-doc〕…〔design-doc✓〕 后）→ **立即停下**，"
            "单独输出 〔design-review〕 方案摘要：1~3 句面向老师的要点"
            "（选择的镜头/骨架/风格/交互方式及理由），然后**停止输出等待老师确认**，不要进入下一阶段。",
            "2. 老师确认后你才会收到\"继续执行\"指令：届时从 design-doc 的**下一阶段**继续，"
            "不要重复 design-doc 之前的工作。",
            "3. 老师可能给出修改意见：你需修订 design-doc 相关决策，然后**重新输出** 〔design-review〕"
            "方案摘要并再次停下等确认（可循环多轮）。",
            "",
            "## 硬约束",
        ]
    constraints = [
        f"1. 产物**只写**到本次请求专属目录 {directory}（相对项目根），严禁修改项目内任何其他文件。",
        "2. 不要读其他请求生成的内容；需要参考时只读基础封装（SKILL.md、references/、既有产物写法）。",
    ]
    constraints.extend(extra_hints)
    constraints.append(
        "**最后输出话题标题**：全部完成后，单独输出一行 〔title〕...〔/title〕，"
        "用 ≤10 字中文短名概括（如\"冒泡排序的过程动画\"）。只输出标题本身，不要标点、"
        "不要\"标题：\"前缀、不要解释。"
    )
    lines.extend(f"{i}. {c}" for i, c in enumerate(constraints, 1))
    lines += ["", "现在开始，按阶段标记契约输出。"]
    return "\n".join(lines)


def _build_prompt(mode: str, requirement: str, directory: str,
                  qa_record: list[dict] | None = None, design_gate: bool = False) -> str:
    """三种模式的简化 prompt（后端单发版，不必逐字翻译前端）。

    段结构：角色/目标 → 需求 → 方法（引 skill）→ 阶段标记契约（步骤序列）→
    硬约束（只写专属目录 + 不改其它文件 + 最后输出 〔title〕）。
    qa_record 非 None 时插入追问记录，elicit 步改为"总结追问结论"（群聊追问收敛后调用）。
    design_gate=True 时追加"设计决策门"契约（design-doc 后输出 〔design-review〕 停下等确认）。
    """
    if mode == "video":
        return _prompt_common(
            mode, requirement, directory,
            role='你是"算法教学视频"生产 Agent，任务：为下面这个课时制作一支 Manim 教学视频（480p15 审片版）。',
            method=(
                "严格按 backend/opencode-skills/algorithm-manim-builder/SKILL.md 六步流程执行"
                "（elicit → design-doc → skeleton-match → produce → render → verify）；"
                "用 glob/grep 快速定位关键信息，参照 manim/scenes/sorting/*_scene.py 的既有写法。"
            ),
            extra_hints=[
                "场景文件顶部带 sys.path 引导样板（向上探测 manim/common），顶层导入公共件（from scene_shell import ...）；"
                "场景类名含 Visualization 且含 construct 方法；一个镜头一个方法；学生可见代码为完整 C++（3~10 行）。",
                "render 步用后台进程 + 轮询渲染 480p15（bash 工具约 15 分钟超时，绝不让 bash 长阻塞；"
                "命令保持单行无管道；每 ~30s 查成片 mp4，已有成片直接进 verify 不重渲）。",
                "verify 步按顺序跑 check_scene_skeleton.py + check_text_collisions.py 自验，抽帧到 frames/，"
                "写自验清单.md，无 P0/P1；不运行 reviewer 做完整审片（避免无限审片超时）。",
            ],
            qa_record=qa_record,
            design_gate=design_gate,
        )
    if mode == "solve":
        return _prompt_common(
            mode, requirement, directory,
            role='你是"算法互动实验"生产 Agent，任务：为下面这个题目/课时生产一份"前端互动实验" spec 数据文件。',
            method=(
                "严格按 .claude/skills/algorithm-interactive-builder/SKILL.md 五步流程执行"
                "（analyze → solve → design → produce → verify）；用 glob/grep 快速定位关键信息，"
                "参照 frontend/src/*Spec.ts 的既有写法（CODE 常量 + 状态克隆 helper + createXxxSpec）。"
            ),
            extra_hints=[
                "spec 的每步 state 必须是不可变快照；message 中文、动作化、≤20 字；codeLine 指向你打印的代码行；"
                "必须至少一步含 expectedAction（可交互），首步 kind=ready、末步 kind=complete。",
                "expectedAction.type 必须对照 references/renderer-selection.md 的\"用户动作契约\"表："
                "sequence 只能用 swap/keep/select；graph/table/recursion/grid/numberArray/interval 只能用 select。",
                "createXxxSpec 参数带默认值；CODE 常量精简（参考 bubbleSortSpec.ts），codeLine 与实际行号一致。",
                "verify 阶段跑 npx tsx scripts/check_specs.ts 自证 error 清零；再跑 python scripts/verify_spec_interactive.py "
                "<产物路径> 自证浏览器能交互到 complete；两道都过才算完成，不过则回 produce 修复。",
            ],
            qa_record=qa_record,
            design_gate=design_gate,
        )
    # elicit（教研提需）
    return _prompt_common(
        mode, requirement, directory,
        role='你是"算法互动实验"的教研生产 Agent：面向 4-6 年级学生的算法课，老师给出一个可能模糊的需求。'
             '先在 elicit 步自问自答 3~5 句把教学需求细化（教学目标 → 受众 → 孩子如何操作），再完成互动 spec 生产。',
        method=(
            "严格按 .claude/skills/algorithm-interactive-builder/SKILL.md 五步流程执行"
            "（elicit → design-doc → spec-match → produce → verify）；用 glob/grep 快速定位关键信息，"
            "参照 frontend/src/*Spec.ts 的既有写法（CODE 常量 + 状态克隆 helper + createXxxSpec）。"
        ),
        extra_hints=[
            "design-doc 步整理交互设计文档要点（步骤引擎、操作与反馈、儿童友好核对）；"
            "spec-match 步按 references/renderer-selection.md 选 1 个渲染器，定合法 kind 与状态形状。",
            "spec 每步 state 不可变快照；message 中文、动作化、≤20 字；首步 kind=ready、末步 kind=complete；"
            "至少一步含 expectedAction；expectedAction.type 对照 references/renderer-selection.md 的\"用户动作契约\"表。",
            "createXxxSpec 参数带默认值；CODE 常量精简；verify 阶段跑 npx tsx scripts/check_specs.ts 自证 error 清零，"
            "再跑 python scripts/verify_spec_interactive.py <产物路径> 自证浏览器能交互到 complete。",
        ],
        qa_record=qa_record,
        design_gate=design_gate,
    )


def _build_elicit_generate_prompt(requirement: str, qa: list[dict], mode: str, directory: str,
                                  gate: bool = False) -> str:
    """追问收敛后的正式生成 prompt：复用 _prompt_common，带全部 Q/A 历史。

    与直接生成走完全相同的六步契约（〔stepkey〕/〔stepkey✓〕 进度链路零改动），
    区别仅在 elicit 步改为"总结追问结论"而不是"自问自答"。
    gate=True 追加设计决策门契约：design-doc 后输出 〔design-review〕 停下等老师确认
    （用户可参与设计决策），确认/修改后继续生产。
    """
    return _build_prompt(mode, requirement, directory, qa_record=qa,
                         design_gate=gate)


def _build_gate_continue_prompt() -> str:
    """设计决策门确认后的放行 prompt：从 design-doc 下一阶段继续，不重复已完成工作。"""
    return "\n".join([
        "老师已确认设计方案。",
        "请从 design-doc 的**下一阶段**继续执行（不要重复 design-doc 及之前的工作），"
        "按阶段标记契约输出后续阶段的开始/完成标记并推进到全部完成，最后输出 〔title〕。",
    ])


def _build_gate_modify_prompt(opinion: str) -> str:
    """设计决策门修改意见 prompt：老师意见回显 + 要求修订后重新输出 〔design-review〕。"""
    return "\n".join([
        "老师对设计方案提出了修改意见：",
        "---意见开始---",
        opinion.strip() or "（老师没有输入具体内容）",
        "---意见结束---",
        "",
        "请按意见修订 design-doc 的相关决策（只改设计，不必重做已完成且与意见无关的部分），"
        "修订完成后**重新输出** 〔design-review〕 方案摘要并**停下等待老师确认**，不要继续进入下一阶段。",
    ])


def _build_elicit_init_prompt(requirement: str, directory: str) -> str:
    """追问初始轮：AI 只问一个问题，不自问自答、不做任何生成（复刻前端 buildBrainstormInitPrompt）。"""
    return "\n".join([
        '你是"算法教学"的**教研追问 Agent**：面向 4-6 年级学生的算法课，老师给出一个可能很模糊的需求，'
        '需要你把开始正式制作前必需的细节逐项问清楚。',
        "",
        "老师的需求（可能模糊、可能缺很多信息）：",
        "---需求开始---",
        requirement or "（老师还没写内容，你可以先请老师描述想做什么）",
        "---需求结束---",
        "",
        "## 追问规则（必须严格遵守）",
        "1. **一次只问一个问题**，不要一次问多个，不要自问自答，不要猜测答案替老师决定。",
        "2. 问题用 〔question〕...〔/question〕 包裹；前面可加 1~2 句背景说明（为什么要问这个、对制作有什么影响），"
        "但整个回答只问一个主题。",
        "3. 想让老师做选择时，把每个具体选项用 〔option〕...〔/option〕 包裹，放在问题末尾"
        "（可嵌在 〔question〕...〔/question〕 内）。例如：〔question〕想让孩子怎么操作交换？"
        "〔option〕点选两数后自动交换〔option〕拖拽两数交换〔/question〕。",
        "4. 选项文本 ≤20 字、具体、可独立作答（不要带编号或\"选项 A\"字样）；一次最多 4 个；"
        "没有真正的选择时就**不要**输出任何 〔option〕 标记。",
        "5. 问完就停，不要继续输出、不要进入生成。老师会逐轮回答，之后你会收到\"老师的回答：…\"。",
        "6. 当老师说\"开始生成/够了/就这样\"之类的信号时，回答一句确认（如\"信息已够，可以开始生成\"）并停，"
        "后续由群内触发正式生成。",
        "",
        f"正式制作时产物将写入 {directory}（本次请求专属目录）。现在，先输出第一条追问。",
    ])


def _build_elicit_answer_prompt(answer: str) -> str:
    """追问后续轮：回显老师回答 + 指令继续只问一个 / 识别开始生成信号（复刻前端 buildBrainstormAnswerPrompt）。"""
    return "\n".join([
        "老师的回答：",
        answer.strip() or "（老师没有输入内容）",
        "",
        "请根据这个回答继续追问：",
        "- 若信息还不完整：按追问规则继续**只问一个**问题（〔question〕...〔/question〕 包裹），问完就停。",
        "- 需要老师做选择时，把每个选项用 〔option〕...〔/option〕 包裹（≤20 字、最多 4 个），放在问题末尾。",
        "- 若老师明确说\"开始生成/够了/就这样\"：用一句确认收尾（如\"信息已够，可以开始生成\"）并停，不要展开生成。",
    ])
