"""/generate 思路追问选项按钮 确定性验证（stub SSE，不依赖真实 Agent/模型）：
伪造 opencode 事件流：assistant 问题（含 〔question〕 + 3 个 〔option〕）+ session.idle，
走真实 reducer/渲染/点击代码。断言：
  1. 首问提交后出现可点选项按钮（≥3）；
  2. 气泡不残留 〔option〕 原始标记；
  3. 点第一个选项 → 老师气泡出现且文本=所点选项、问题按钮变禁用、输入框清空。

依赖：后端 127.0.0.1:8000 在线（/me、/provider 走真实后端，其余被 stub）。
"""

import json
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
SID = "test-session"

QUESTION_TEXT = (
    "先确认操作方式，这直接决定互动形态。\n"
    "〔question〕想让孩子用什么方式交换两个数？"
    "〔option〕点选两个数后自动交换"
    "〔option〕拖拽两个数交换"
    "〔option〕输入要交换的下标"
    "〔/question〕"
)


def sse_events():
    """构造 opencode 风格 SSE 事件序列：问题流 + 本轮结束。"""
    return [
        {"type": "message.updated", "properties": {"sessionID": SID, "info": {"id": "m1", "role": "assistant"}}},
        {"type": "message.part.updated", "properties": {
            "sessionID": SID,
            "part": {"id": "p1", "type": "text", "text": QUESTION_TEXT, "messageID": "m1"},
        }},
        {"type": "session.idle", "properties": {"sessionID": SID}},
    ]


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    body = "".join(f"data: {json.dumps(evt)}\n\n" for evt in sse_events())

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})

        served = {"n": 0}

        def handle_session(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "session_id": SID}))

        def handle_events(route):
            # 首次：返回罐头事件流；重连（EventSource 自动重试）直接中止，避免事件重放
            if served["n"] > 0:
                return route.abort()
            served["n"] += 1
            route.fulfill(
                status=200,
                content_type="text/event-stream",
                headers={"Connection": "keep-alive", "Cache-Control": "no-cache"},
                body=body,
            )

        def handle_message(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))

        page.route("**/api/agent/session", handle_session)
        page.route("**/api/agent/events", handle_events)
        page.route("**/api/agent/session/*/message", handle_message)

        page.goto(BASE)
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)

        page.locator("textarea.generate-composer-input").fill("## 目标课时\n冒泡排序互动实验。")
        page.locator("button.generate-composer-primary").click()
        page.wait_for_timeout(300)

        # 等首问提交：出现可用选项按钮
        buttons = page.locator(".brainstorm-msg.agent .bubble button.brainstorm-option")
        try:
            buttons.first.wait_for(state="visible", timeout=15000)
            page.wait_for_function(
                """() => {
                  const b = document.querySelector('.brainstorm-msg.agent .bubble button.brainstorm-option');
                  return b && !b.disabled;
                }""",
                timeout=15000,
            )
        except Exception as exc:
            page.screenshot(path="scripts/frame_checks/brainstorm_options_stub_fail.png")
            check("首问出现可点选项按钮", False, f"{str(exc)[:120]}")
            browser.close()
            print(f"\n{len(failures)} FAILURES: {failures}")
            sys.exit(1)

        count = buttons.count()
        check("选项按钮数量 ≥3", count >= 3, f"count={count}")

        # 布局：每个选项占一行（各按钮 Y 坐标不同、左对齐 X 相同）
        boxes = [buttons.nth(i).bounding_box() for i in range(count)]
        ys = [round(b["y"]) for b in boxes if b]
        xs = [round(b["x"]) for b in boxes if b]
        check("选项各占一行（Y 不同）", len(set(ys)) == len(ys), f"ys={ys}")
        check("选项左对齐（X 相同）", len(set(xs)) == 1, f"xs={xs}")

        bubble_html = page.locator(".brainstorm-msg.agent .bubble").evaluate("(el) => el.innerHTML")
        check("气泡不残留 〔option〕 标记", "〔option〕" not in bubble_html)
        check("气泡渲染问题 Markdown（含 <p>）", "<p" in bubble_html or "<strong" in bubble_html)

        # 选项文本 = 所点按钮文本
        labels = buttons.all_inner_texts()
        check("选项文本正确", labels[0] == "点选两个数后自动交换", f"labels={labels}")

        page.screenshot(path="scripts/frame_checks/brainstorm_options_stub_before.png")

        # 点第一个选项
        buttons.first.click()
        page.wait_for_timeout(400)

        teacher = page.locator(".brainstorm-msg.teacher .bubble")
        try:
            teacher.first.wait_for(state="visible", timeout=5000)
            check("点按钮生成老师气泡", "点选两个数后自动交换" in teacher.first.inner_text())
        except Exception:
            check("点按钮生成老师气泡", False, "5s 内未出现")

        # 问题气泡按钮已禁用（本轮已回答，防重复发送）
        still_enabled = page.evaluate(
            """() => {
              const btns = document.querySelectorAll('.brainstorm-msg.agent .bubble button.brainstorm-option');
              return Array.from(btns).filter(b => !b.disabled).length;
            }"""
        )
        check("回答后选项按钮禁用", still_enabled == 0, f"enabled={still_enabled}")

        # 输入框清空（sendBrainstormAnswer 清了 draft）
        check("输入框已清空", page.locator("textarea.generate-composer-input").input_value() == "")

        page.screenshot(path="scripts/frame_checks/brainstorm_options_stub_after.png")
        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
