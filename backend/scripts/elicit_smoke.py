"""serve 冒烟：真实 opencode 会话跑群聊追问链路（elicit phase）。

用法：cd backend && python scripts/elicit_smoke.py

验证点：
1. start_generation(phase="elicit") → 会话创建 + _session_phase 标记
2. SSE 等到 session.idle → 测试 hook 收到含 〔question〕 的追问文本
3. elicit idle ≠ 完成：runs.json stage 仍为"追问中"、不推完成卡片
4. send_message(回答, phase="elicit") → 第二轮 idle → 再次收到问题
5. 清理：cancel 会话 + 删 runs 记录 + 删产物目录

用 local 用户（端口 46952），不干扰 4404 上的正式生成。
"""
from __future__ import annotations

import io
import json
import queue
import secrets
import sys
import threading
import time
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx

from app.agent import manager

hook_calls: list[tuple[str, str, bool]] = []


def wait_idle(session_id: str, port: int, pw: str, timeout_s: float) -> tuple[str, str | None]:
    """SSE 订阅 /event，等到该会话 idle 或 error，返回 (event_type, error_msg)。"""
    auth = httpx.BasicAuth("opencode", pw)
    evq: queue.Queue = queue.Queue()
    deadline = time.time() + timeout_s

    def reader() -> None:
        try:
            with httpx.stream("GET", f"http://127.0.0.1:{port}/event", auth=auth,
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

    threading.Thread(target=reader, daemon=True).start()
    while time.time() < deadline:
        try:
            ev = evq.get(timeout=2)
        except queue.Empty:
            continue
        props = ev.get("properties", {}) or {}
        esid = props.get("sessionID")
        etype = ev.get("type", "")
        if esid and esid != session_id:
            continue
        if etype == "session.idle":
            return "idle", None
        if etype == "session.error":
            err = props.get("error") or {}
            if isinstance(err, dict):
                err = err.get("message", str(err))
            return "error", str(err)[:300]
    return "timeout", f"{timeout_s:.0f}s 内未 idle"


def main() -> None:
    user = "local"
    port = 46952  # 与 .opencode-ports.json[local] 一致
    pw = Path(f".opencode-{user}.password").read_text(encoding="utf-8").strip()
    hex_id = "e1icitsmoke" + secrets.token_hex(2)  # 测试专属 hex
    directory = f"frontend/src/agent-output/{user}/{hex_id}"

    from app.feishu.events import (
        _build_elicit_init_prompt, _build_elicit_answer_prompt,
        _build_elicit_generate_prompt, _parse_question,
    )

    manager.set_elicit_idle_hook(user, lambda sid, text, err: hook_calls.append((sid, text, err)))

    sid = ""
    try:
        sid = _run(user, port, pw, hex_id, directory)
    finally:
        # 清理：cancel 会话 + 删 runs 记录 + 删产物目录 + 删日志（断言失败也要清）
        if sid:
            try:
                httpx.post(f"http://127.0.0.1:{port}/session/{sid}/cancel",
                           auth=httpx.BasicAuth("opencode", pw), timeout=10, trust_env=False)
            except Exception as exc:
                print(f"cancel 失败（忽略）: {exc}")
        runs_file = Path("agent-runs") / user / "runs.json"
        recs = json.loads(runs_file.read_text(encoding="utf-8")) if runs_file.exists() else []
        recs = [r for r in recs if r.get("hex_id") != hex_id]
        runs_file.write_text(json.dumps(recs, ensure_ascii=False, indent=2), encoding="utf-8")
        out_dir = Path("../frontend/src/agent-output") / user / hex_id
        if out_dir.exists():
            import shutil
            shutil.rmtree(out_dir)
        logf = Path("agent-runs") / f"ses_{sid}.log"
        if logf.exists():
            logf.unlink()
        print("清理完成 ✓")


def _run(user: str, port: int, pw: str, hex_id: str, directory: str) -> str:
    """完整追问链路（返回 session_id，供 main finally 清理）。"""
    from app.feishu.events import (
        _build_elicit_init_prompt, _build_elicit_answer_prompt,
        _build_elicit_generate_prompt, _parse_question,
    )

    # 1) 建追问会话（复刻 _begin_elicitation：start_generation + record_run）
    print("=== 1. start_generation(phase=elicit) ===")
    resp = manager.start_generation(user, _build_elicit_init_prompt("做一个高精度乘法的教学动画", directory),
                                    directory=directory, hex_id=hex_id, phase="elicit")
    sid = resp["session_id"]
    print(f"session={sid} hex={hex_id[:12]}")
    manager.record_run(user, hex_id, "video", title="", status="generating",
                       stage="追问中", session_id=sid)

    # 2) 等第一轮 idle
    print("=== 2. 等第一轮 idle（模型组织问题，可能 30~90s） ===")
    etype, err = wait_idle(sid, port, pw, 240)
    print(f"事件: {etype} {err or ''}")
    assert etype == "idle", f"追问第一轮失败: {err}"
    assert len(hook_calls) == 1, f"hook 应恰好 1 次，实际 {len(hook_calls)}"
    r_text = hook_calls[0][1]
    question, options = _parse_question(r_text)
    print(f"问题: {question}")
    print(f"选项: {options}")
    assert question and not question.startswith("〔"), "问题解析失败"
    assert "〔question〕" in r_text, "AI 未守契约输出 〔question〕"

    # 3) elicit idle ≠ 完成：runs 记录应还在且 stage=追问中
    print("=== 3. elicit idle 不终结 runs 记录 ===")
    runs_file = Path("agent-runs") / user / "runs.json"
    recs = json.loads(runs_file.read_text(encoding="utf-8")) if runs_file.exists() else []
    rec = next((r for r in recs if r.get("hex_id") == hex_id), None)
    print(f"runs 记录: stage={rec.get('stage') if rec else None} status={rec.get('status') if rec else None}")
    assert rec and rec.get("stage") == "追问中" and rec.get("status") == "generating", "elicit idle 不应终结 runs 记录"

    # 4) 回答 → 第二轮 idle
    print("=== 4. 回答 → 第二轮 idle ===")
    manager.send_message(user, sid, _build_elicit_answer_prompt("用竖式。"), phase="elicit")
    etype, err = wait_idle(sid, port, pw, 240)
    print(f"事件: {etype} {err or ''}")
    assert etype == "idle", f"追问第二轮失败: {err}"
    assert len(hook_calls) == 2, f"hook 应恰好 2 次，实际 {len(hook_calls)}"
    q2, opts2 = _parse_question(hook_calls[1][1])
    print(f"第二轮问题: {q2}")
    assert q2, "第二轮问题解析失败"

    # 5) 收敛 prompt 检查（不发正式生成，只检查构造）
    print("=== 5. 收敛 prompt 构造 ===")
    qa = [{"question": "用什么方式演示？", "answer": "用竖式。"}]
    gen_prompt = _build_elicit_generate_prompt("做一个高精度乘法的教学动画", qa, "video", directory)
    assert "追问记录" in gen_prompt and "竖式" in gen_prompt, "收敛 prompt 应含追问记录"
    assert "〔elicit〕" in gen_prompt, "收敛 prompt 应含 elicit 阶段契约"
    print("收敛 prompt: 含追问记录 ✓ 含六步契约 ✓")
    return sid


if __name__ == "__main__":
    main()
