"""设计决策门 mock 测试（无 serve / 无飞书网络）：验证 events.py 门状态机 + agent.py 门拦截。

模拟 app.agent.manager（惰性 import 从模块属性读），patch im.send_card 收集发送记录；
AgentManager 门拦截用真实类但 patch _fetch_last_assistant_text / _auth 等避免网络。

跑法：cd backend && python scripts/gate_mock_test.py
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

passed = []
failed = []


def check(name: str, cond: bool, detail: str = "") -> None:
    (passed if cond else failed).append(name)
    print(f"{'PASS' if cond else 'FAIL'} {name} {detail}")


def main() -> None:
    import types
    import unittest.mock as mock

    import app.feishu.events as ev
    import app.feishu.im as im
    import app.agent as ag_module

    # ---- 0) gate prompt 契约 ----
    p = ev._build_elicit_generate_prompt("做一个辗转相除法的视频", [], "video", "x", gate=True)
    check("gate prompt 含决策门契约", "设计决策门" in p and "〔design-review〕" in p)
    p0 = ev._build_elicit_generate_prompt("做一个辗转相除法的视频", [], "video", "x", gate=False)
    check("非 gate prompt 无决策门契约", "设计决策门" not in p0)
    pc = ev._build_gate_continue_prompt()
    pm = ev._build_gate_modify_prompt("镜头顺序改成先易后难")
    check("continue/modify prompt 构造", "下一阶段" in pc and "重新输出" in pm and "镜头顺序改成先易后难" in pm)

    # ---- 1) 假 manager（记录 send_message 调用） ----
    class _FakeManager:
        def __init__(self):
            self.sent = []
            self.cancelled = []
        def set_elicit_idle_hook(self, username, hook): pass
        def set_design_gate_idle_hook(self, username, hook): pass
        def send_message(self, username, session_id, text, phase=None, gate=False):
            self.sent.append((phase, gate, text))
            return {"ok": True, "session_id": session_id}
        def cancel_session(self, username, session_id):
            self.cancelled.append(session_id)
            return {"ok": True}
        def record_run(self, *a, **k): return {"ok": True}
    fake = _FakeManager()

    sent_cards: list[tuple] = []
    # events 里是惰性 `from app.agent import manager` → 在 app.agent 模块属性上 patch
    with mock.patch.object(ag_module, "manager", fake), \
         mock.patch.object(im, "send_card", lambda t, i, c: sent_cards.append((t, (c.get("header", {}).get("title") or {}).get("content", "")))):

        # ---- 2) _begin_formal_generation 登记门 + gate=True ----
        st = ev._ElicitState(
            chat_key="group:oc_test", username="u_test", session_id="ses_gate1",
            hex_id="aa00000000000001", mode="video",
            requirement="辗转相除法视频", directory="d", receiver=("chat_id", "oc_test"),
        )
        st.qa = [{"question": "q1?", "answer": "a1"}]
        ev._begin_formal_generation(st, reason="signal")
        gs = ev._gate_by_chat.get("group:oc_test")
        check("门已登记", gs is not None and gs.session_id == "ses_gate1")
        check("send gate=True", fake.sent and fake.sent[-1][1] is True and "设计决策门" in fake.sent[-1][2])
        check("pending 已清", "group:oc_test" not in ev._pending)

        # ---- 3) _on_design_gate_idle：解析摘要 → 决策卡 ----
        gate_text = (
            "〔design-doc〕设计文档……〔design-doc✓〕\n"
            "〔design-review〕采用分段竖式动画：先一位数×大数（进位高亮），"
            "再过渡到大数×大数；代码区展示完整 C++ 竖式。理由：先易后难、直观。〔/design-review〕"
        )
        ev._on_design_gate_idle("ses_gate1", gate_text)
        check("决策卡已发", any("设计待确认" in t for _, t in sent_cards), str([t for _, t in sent_cards]))
        check("waiting=True 且摘要已存", gs.waiting and "分段竖式" in gs.last_summary)
        # idle 重放幂等
        n_before = len(sent_cards)
        ev._on_design_gate_idle("ses_gate1", gate_text)
        check("idle 重放不重复发卡", len(sent_cards) == n_before)

        # ---- 4) 确认 → continue prompt + 门清除 ----
        ev._handle_gate_reply(gs, "继续")
        check("确认走 continue", fake.sent and "下一阶段" in fake.sent[-1][2])
        check("确认后门清除", "group:oc_test" not in ev._gate_by_chat and "ses_gate1" not in ev._gate_by_sid)
        check("确认回执卡", any("已确认" in t for _, t in sent_cards))

        # ---- 5) 修改意见 → modify prompt + gate 重新武装 ----
        gs2 = ev._GateState(
            chat_key="group:oc_test", username="u_test", session_id="ses_gate2",
            hex_id="aa00000000000002", mode="video",
            requirement="r", directory="d", receiver=("chat_id", "oc_test"),
        )
        with ev._ELICIT_LOCK:
            ev._gate_by_chat["group:oc_test"] = gs2
            ev._gate_by_sid["ses_gate2"] = "group:oc_test"
        ev._handle_gate_reply(gs2, "镜头顺序换成先讲进位")
        check("修改走 modify 且 gate=True", fake.sent and "重新输出" in fake.sent[-1][2] and fake.sent[-1][1] is True)
        check("修改后门仍存在", ev._gate_by_chat.get("group:oc_test") is gs2)

        # ---- 6) 路由：门进行中收到普通消息 → gate 分支；确认词整条才算 ----
        ev._handle_gate_reply(gs2, "可以，但镜头顺序调整下")  # 含"可以"但非整条 → 修改意见
        check("半确认词走修改", fake.sent and "重新输出" in fake.sent[-1][2])
        ev._handle_gate_reply(gs2, "OK")
        check("OK 整条确认", "下一阶段" in fake.sent[-1][2])

        # ---- 7) 取消门 → cancel_session ----
        gs3 = ev._GateState(
            chat_key="group:oc_test", username="u_test", session_id="ses_gate3",
            hex_id="aa00000000000003", mode="video",
            requirement="r", directory="d", receiver=("chat_id", "oc_test"),
        )
        with ev._ELICIT_LOCK:
            ev._gate_by_chat["group:oc_test"] = gs3
            ev._gate_by_sid["ses_gate3"] = "group:oc_test"
        ev._cancel_gate(gs3)
        check("取消调用 cancel_session", fake.cancelled == ["ses_gate3"])
        check("取消后门清除", "group:oc_test" not in ev._gate_by_chat)

        # ---- 8) agent.py 门拦截（真实类 + patch 网络路径） ----
        import app.agent as ag
        mgr = ag.AgentManager("u_test", 46999)
        hook_calls = []
        mgr.set_design_gate_idle_hook(lambda sid, txt: hook_calls.append((sid, txt)))
        mgr._session_hex["ses_x"] = "bb00000000000001"
        mgr._session_phase["ses_x"] = "generate"
        mgr._design_gate_pending["ses_x"] = True
        with mock.patch.object(mgr, "_fetch_last_assistant_text",
                               return_value="……〔design-review〕采用分段动画〔/design-review〕"):
            mgr._mark_session_terminal("ses_x", error=False)
        check("agent 门拦截：hook 收到文本", len(hook_calls) == 1 and "分段动画" in hook_calls[0][1])
        check("agent 门拦截：不标 done", mgr._load_runs() == [] or all(
            r.get("hex_id") != "bb00000000000001" for r in mgr._load_runs()))
        check("agent 门拦截：pending 一次性", mgr._design_gate_pending.get("ses_x") is None)

        # 无标记文本 → 不拦截（回落正常终态）
        mgr2 = ag.AgentManager("u_test", 46999)
        mgr2._session_hex["ses_y"] = "bb00000000000002"
        mgr2._session_phase["ses_y"] = "generate"
        mgr2._design_gate_pending["ses_y"] = True
        mgr2._mark_session_terminal("ses_y", error=False)
        check("无〔design-review〕不拦截", mgr2._design_gate_pending.get("ses_y") is True)

    print(f"\n{len(passed)} passed, {len(failed)} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
