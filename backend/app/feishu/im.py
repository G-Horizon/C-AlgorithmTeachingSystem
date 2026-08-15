"""飞书 IM 卡片推送：Agent 生成完成通知（IP-02）+ 判题 Accepted 通知（IP-02）。

供 IP-02 / IP-05 复用的统一入口：
- agent_done_card / accepted_card —— 卡片 JSON 2.0 构造（纯函数，可单测）
- send_card(receive_id_type, receive_id, card) —— 底层发送（走 client.request，失败静默）
- notify_agent_done / notify_accepted —— 高级封装（自动解析接收方 + writer.enqueue + 幂等）

约束与现有代码一致：
- 所有飞书写操作必须经 feishu.writer.enqueue 串行投递（同一表不支持并发写 / 失败只记日志）
- 未配置 FEISHU_APP_ID/SECRET（client.enabled=False）或未配置接收方时静默跳过
- 任何异常吞掉返回 {ok: False}，绝不阻塞主流程、绝不抛到上层
"""
from __future__ import annotations

import json
import logging
import os
import re
from pathlib import Path

from .client import client, _env_local_value
from . import writer

_log = logging.getLogger("feishu.im")

# backend/app/feishu/im.py → 项目根
PROJECT_ROOT = Path(__file__).resolve().parents[3]
AGENT_OUTPUT_DIR = PROJECT_ROOT / "frontend" / "src" / "agent-output"
# 卡片里的产物直达链接需要公网绝对 URL（与 app.agent 的 APP_PUBLIC_BASE_URL 默认一致）
APP_PUBLIC_BASE_URL = os.getenv("APP_PUBLIC_BASE_URL", "https://site.zhjnotfound.top")
# Accepted 卡片按钮直达地址（做题系统首页）
ACCEPTED_BUTTON_URL = "https://site.zhjnotfound.top"

MODE_LABELS = {"elicit": "教研提需", "solve": "习题求解", "video": "视频生成"}

# 阶段 key → 中文展示名（与 frontend agentEventMapping / agentPrompt 的步骤契约一致）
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
# 各模式阶段序列（用于进度卡片 "第 N 步 / 共 M 步"）
MODE_STEPS = {
    "elicit": ("elicit", "design-doc", "spec-match", "produce", "verify"),
    "solve": ("analyze", "solve", "design", "produce", "verify"),
    "video": ("elicit", "design-doc", "skeleton-match", "produce", "render", "verify"),
}


def mode_label(mode: str) -> str:
    """模式 → 中文标签（对齐 bitable.TASK_MODE_OPTIONS）。"""
    return MODE_LABELS.get(mode or "", mode or "未知模式")


def step_index_total(mode: str, step: str) -> tuple[int, int]:
    """step 在模式序列里的序号（1 起）与总数；未知 step 返回 (0, total)。"""
    seq = MODE_STEPS.get(mode, ())
    total = len(seq)
    if step in seq:
        return seq.index(step) + 1, total
    return 0, total


def _safe_username(username: str) -> str:
    """清洗用户名（与 app.agent 一致），防止路径穿越 / 非法目录字符。"""
    cleaned = re.sub(r"[^\w\-.]", "_", username or "").strip("._")
    return cleaned or "local"


def _output_url_for(username: str, hex_id: str) -> str | None:
    """从该用户 hex 目录推导产物直达 URL（交互 spec 用 ?file=，视频/其它产物用 ?hex=）。

    与 AgentManager._output_url_for 的规则保持一致；找不到产物目录时返回 None（卡片只显示文本）。
    """
    hex_dir = AGENT_OUTPUT_DIR / _safe_username(username) / hex_id
    if not hex_dir.is_dir():
        return None
    ts_files = [p for p in hex_dir.rglob("*.ts") if "__pycache__" not in p.parts]
    if ts_files:
        # ?file= 需带完整相对路径 username/hex/file.ts（前端 specFiles.includes 精确匹配）
        return f"{APP_PUBLIC_BASE_URL}/interactive/agent-output?file={_safe_username(username)}/{hex_id}/{ts_files[0].name}"
    if any(hex_dir.rglob("*")):
        return f"{APP_PUBLIC_BASE_URL}/interactive/agent-output?hex={hex_id}"
    return None


# ---------- 卡片构造（JSON 2.0，纯函数） ----------

def agent_done_card(hex_id: str, mode: str, title: str, output_url: str | None) -> dict:
    """「生成完成」卡片：header 绿色 + 标题/模式/状态 + 「查看产物」按钮。

    没有 output_url 时省略按钮，只显示文本（避免死链）。
    """
    elements: list[dict] = [
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": "\n".join([
                    f"**标题**：{title or '未命名课时'}",
                    f"**模式**：{mode_label(mode)}",
                    "**状态**：待审",
                ]),
            },
        }
    ]
    if output_url:
        elements.append({
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": f"[**查看产物 →**]({output_url})",
            },
        })
    return {
        "schema": "2.0",
        "config": {"wide_screen_mode": True},
        "header": {"template": "green", "title": {"tag": "plain_text", "content": "生成完成"}},
        "body": {"elements": elements},
    }


def accepted_card(problem_title: str, run_time_ms: int | None) -> dict:
    """「判题结果」卡片：header 绿色 + Accepted/用时/题目 + 「进入系统做题」按钮。"""
    time_txt = f"用时 {run_time_ms} ms" if run_time_ms is not None else "用时 --"
    elements: list[dict] = [
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": f"✅ **Accepted** · {time_txt} · 题目：{problem_title or '--'}",
            },
        },
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": f"[**进入系统做题 →**]({ACCEPTED_BUTTON_URL})",
            },
        },
    ]
    return {
        "schema": "2.0",
        "config": {"wide_screen_mode": True},
        "header": {"template": "green", "title": {"tag": "plain_text", "content": "判题结果"}},
        "body": {"elements": elements},
    }


def progress_card(hex_id: str, mode: str, step: str, title: str = "",
                  steps_done: list[str] | None = None, summary: str = "") -> dict:
    """阶段完成进度卡片：header 琥珀色「生成进度」+ 步骤链（✓/⬜）+ 当前步摘要。

    steps_done 非空时展示完整步骤链（已完成 ✓ / 当前 ▶ / 未到 ⬜），
    None 时回落只显示当前步（兼容旧调用方）。summary 为当前步的公开摘要（契约输出）。
    """
    label = STEP_LABELS.get(step, step)
    idx, total = step_index_total(mode, step)
    progress_txt = f"第 {idx} 步 / 共 {total} 步" if idx else "生成中"
    elements: list[dict] = [
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": "\n".join([
                    f"**{title or '生成中'}**",
                    f"模式：{mode_label(mode)} · 编号 `{hex_id[:8]}`",
                ]),
            },
        },
    ]
    # 步骤链：已完成 ✓ / 当前步 ▶ / 未到 ⬜（按模式序列顺序）
    seq = MODE_STEPS.get(mode, ())
    if steps_done is not None and seq:
        done_set = set(steps_done)
        chain_lines = []
        for key in seq:
            sname = STEP_LABELS.get(key, key)
            if key in done_set:
                chain_lines.append(f"✅ {sname}")
            elif key == step:
                chain_lines.append(f"▶ **{sname}**")
            else:
                chain_lines.append(f"⬜ {sname}")
        elements.append({
            "tag": "div",
            "text": {"tag": "lark_md", "content": "\n".join(chain_lines)},
        })
    cur_line = f"✅ **{label}** 完成 · {progress_txt}"
    if summary:
        cur_line += f"\n{summary}"
    elements.append({
        "tag": "div",
        "text": {"tag": "lark_md", "content": cur_line},
    })
    return {
        "schema": "2.0",
        "config": {"wide_screen_mode": True},
        "header": {
            "template": "amber",
            "title": {"tag": "plain_text", "content": f"生成进度 · {mode_label(mode)} · {hex_id[:8]}"},
        },
        "body": {"elements": elements},
    }


# ---------- 追问卡片（群聊需求追问：AI 问一个问题 → 用户回答 → 收敛进生成） ----------

def _card(header_template: str, header_title: str, contents: list[str]) -> dict:
    """卡片 JSON 2.0 通用构造：header + 若干 markdown 文本行。

    空字符串内容一律过滤（实测空内容 div 会连坐吞掉下一行，导致问题句不显示）。
    """
    elements = [
        {"tag": "div", "text": {"tag": "lark_md", "content": c}}
        for c in contents if c is not None and str(c).strip()
    ]
    return {
        "schema": "2.0",
        "config": {"wide_screen_mode": True},
        "header": {"template": header_template, "title": {"tag": "plain_text", "content": header_title}},
        "body": {"elements": elements},
    }


def question_card(hex_id: str, mode: str, round_no: int, question: str,
                  options: list[str], requirement: str) -> dict:
    """需求追问问题卡片：需求 + 加粗问题 + 编号选项（飞书卡片 V2 不支持 action 按钮，
    用编号列表 + "回复数字或文字"提示，用户回复数字由 events 层映射回选项文本）。

    注意：body 里不能放空内容 div（实测会连带吞掉下一行），问题必须独立可见。
    """
    contents = [
        f"**需求**：{requirement[:60]}",
        f"**❓ {question}**",
    ]
    if options:
        opt_lines = [f"{i}. {o}" for i, o in enumerate(options[:4], 1)]
        contents.append("\n".join(opt_lines))
        contents.append("直接回复数字（如 `1`）选择，或输入文字回答；回复「开始生成」直接开工")
    else:
        contents.append("直接回复文字回答；回复「开始生成」直接开工")
    return _card("amber", f"需求追问 · 第 {round_no} 轮 · {hex_id[:8]}", contents)


def decision_card(hex_id: str, mode: str, summary: str, requirement: str) -> dict:
    """设计决策卡：design-doc 完成后 AI 停下，把方案摘要发给老师确认。

    老师回复「继续/确认/没问题」等确认词放行；回复其他文本作为修改意见重走设计门。
    """
    contents = [
        f"**需求**：{requirement[:60]}",
        f"**设计文档已完成** · 模式：{mode_label(mode)} · 编号 `{hex_id[:8]}`",
        f"**📐 方案摘要**：\n{summary or '（Agent 没有输出摘要，请回复「继续」或修改意见）'}",
        "回复 **「继续」** 确认该方案，进入后续生产；或直接回复**修改意见**（如\"镜头顺序改成先易后难\"）",
    ]
    return _card("purple", f"设计待确认 · {mode_label(mode)} · {hex_id[:8]}", contents)


def received_card(requirement: str, mode: str, hex_id: str) -> dict:
    """追问会话已建立的回执卡片。"""
    return _card("blue", "已收到需求，开始整理问题",
                 [f"**需求**：{requirement[:60]}", f"模式：{mode_label(mode)} · 编号 `{hex_id[:8]}`",
                  "我会先问几个关键问题确认细节，问完你说「开始生成」就开工 💬"])


def thinking_card(hex_id: str, mode: str) -> dict:
    """AI 正在组织问题时的提示卡（追问轮提交后、idle 前）。"""
    return _card("amber", "正在思考…",
                 [f"模式：{mode_label(mode)} · 编号 `{hex_id[:8]}`", "正在整理下一个问题，稍等片刻～"])


def cancel_card(requirement: str, mode: str, hex_id: str) -> dict:
    """用户取消追问的确认卡片。"""
    return _card("grey", "已取消",
                 [f"**需求**：{requirement[:60]}", f"模式：{mode_label(mode)} · 编号 `{hex_id[:8]}`",
                  "本次需求已取消。随时重新 @我 提新需求 🙌"])


def error_card(msg: str) -> dict:
    """错误提示卡片。"""
    return _card("red", "出错了", [msg])


# ---------- 发送 ----------

def send_card(receive_id_type: str, receive_id: str, card: dict) -> dict:
    """发送一张交互卡片。失败静默：吞掉异常返回 {ok: False}，绝不抛到上层。

    receive_id_type 取值：open_id / user_id / union_id / email / chat_id。
    调用方应在 writer.enqueue 中投递（本函数可安全在 writer 线程内执行）。
    """
    try:
        if not client.enabled:
            return {"ok": False, "reason": "feishu_not_configured"}
        if not receive_id:
            return {"ok": False, "reason": "empty_receive_id"}
        resp = client.request(
            "POST", "/open-apis/im/v1/messages",
            params={"receive_id_type": receive_id_type},
            json={
                "receive_id": receive_id,
                "msg_type": "interactive",
                "content": json.dumps(card, ensure_ascii=False),
            },
        )
        if resp.get("code") == 0:
            return {"ok": True}
        _log.warning("发送卡片失败 code=%s msg=%s receive=%s...", resp.get("code"),
                     resp.get("msg"), str(receive_id)[:12])
        return {"ok": False, "code": resp.get("code"), "msg": resp.get("msg")}
    except Exception as exc:  # 网络 / 权限 / 限流等一律静默
        _log.warning("发送卡片异常: %s", exc)
        return {"ok": False, "error": f"{type(exc).__name__}: {exc}"}


def _resolve_receiver() -> tuple[str, str] | None:
    """解析卡片接收方：优先教研群 chat_id（FEISHU_CHAT_ID），其次开发期单人
    open_id（FEISHU_DEV_OPEN_ID）；都没配置则返回 None（调用方跳过，不推送）。
    """
    chat_id = _env_local_value("FEISHU_CHAT_ID")
    if chat_id:
        return ("chat_id", chat_id)
    open_id = _env_local_value("FEISHU_DEV_OPEN_ID")
    if open_id:
        return ("open_id", open_id)
    return None


# ---------- 幂等（简单 LRU） ----------

# 已推送标记：key=(receive_id, hex_id[, step])，最近 200 条。防止后台 watcher 重连/事件重放
# 对同一产物重复推送「生成完成」/「进度」卡片。
_SENT_LRU: dict[tuple, None] = {}
_SENT_LRU_MAX = 200


def _already_sent(receive_id: str, hex_id: str) -> bool:
    """幂等标记：已发过返回 True（不再发）；首次返回 False 并记入缓存。"""
    return _already_sent_key((receive_id, hex_id))


def _already_sent_key(key: tuple) -> bool:
    """通用幂等：key 已存在返回 True；首次返回 False 并记入缓存（LRU 淘汰最早插入）。"""
    if key in _SENT_LRU:
        return True
    _SENT_LRU[key] = None
    while len(_SENT_LRU) > _SENT_LRU_MAX:
        _SENT_LRU.pop(next(iter(_SENT_LRU)))  # 丢弃最早插入的键（dict 保持插入序）
    return False


# ---------- 高级封装（挂接点用：都内部 writer.enqueue + try/except） ----------

def _resolve_target(receiver: tuple[str, str] | None) -> tuple[str, str] | None:
    """解析卡片接收方：显式 receiver（事件消息来源群/私聊）优先，其次
    FEISHU_CHAT_ID（教研群）、FEISHU_DEV_OPEN_ID（开发单人）；都没有返回 None。"""
    if receiver and receiver[0] and receiver[1]:
        return receiver
    return _resolve_receiver()


def notify_agent_done(username: str, hex_id: str, mode: str, title: str,
                      receiver: tuple[str, str] | None = None) -> None:
    """Agent 生成完成卡片（IP-02）：后台会话终态标 done 后投递。

    供 app.agent._mark_session_terminal 在后台 watcher 线程里 enqueue 调用。
    内部解析接收方（优先事件来源 receiver）→ 构造产物直达 URL → enqueue send_card；
    任何失败静默。
    """
    try:
        if not client.enabled:
            return
        target = _resolve_target(receiver)
        if not target:
            return
        receive_id_type, receive_id = target
        if _already_sent(receive_id, hex_id):
            return
        card = agent_done_card(hex_id, mode, title, _output_url_for(username, hex_id))
        writer.enqueue(send_card, receive_id_type, receive_id, card)
    except Exception:
        pass


def notify_progress(hex_id: str, mode: str, step: str, title: str = "",
                    receiver: tuple[str, str] | None = None,
                    steps_done: list[str] | None = None, summary: str = "") -> None:
    """阶段完成进度卡片（IP-05 进度推送）：后台 watcher 解析 〔stepkey✓〕 后投递。

    接收方优先事件来源 receiver，回落 _resolve_receiver；按 (receive_id, hex_id, step)
    幂等去重，同一阶段只推一次；任何失败静默。
    steps_done/summary 由 agent.py 步骤缓存提供（✓ 链 + 当前步摘要）。
    """
    try:
        if not client.enabled:
            return
        target = _resolve_target(receiver)
        if not target:
            return
        receive_id_type, receive_id = target
        key = (receive_id, hex_id, step)
        if _already_sent_key(key):
            return
        card = progress_card(hex_id, mode, step, title, steps_done, summary)
        writer.enqueue(send_card, receive_id_type, receive_id, card)
    except Exception:
        pass


def notify_accepted(problem_title: str, run_time_ms: int | None) -> None:
    """判题 Accepted 卡片（IP-02）：main.py submit() 里判题通过时调用。

    内部解析接收方 → 构造 accepted_card → enqueue send_card；任何失败静默。
    """
    try:
        if not client.enabled:
            return
        receiver = _resolve_receiver()
        if not receiver:
            return
        receive_id_type, receive_id = receiver
        card = accepted_card(problem_title, run_time_ms)
        writer.enqueue(send_card, receive_id_type, receive_id, card)
    except Exception:
        pass
