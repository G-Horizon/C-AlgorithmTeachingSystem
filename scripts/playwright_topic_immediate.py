"""/generate 首次提出需求 → 左侧立刻新建话题（stub SSE，不完成生成）：
1. 填需求 → 点「开始追问」；
2. 断言左侧话题列表立刻出现一条记录：status=generating、标题=需求开头的临时标题；
3. 断言 POST /api/agent/runs 在生成完成前就被调用（status=generating）。
"""

import json
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
SID = "immediate-topic-session"
REQUIREMENT = "## 目标课时\n冒泡排序的交换次数\n孩子点选两个数比较。"


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    captured = {"posts": []}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})

        def handle_session(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "session_id": SID}))

        def handle_events(route):
            # 只发一个问题，不发 idle → 生成停留在 brainstorm 进行中
            events = [
                {"type": "message.updated", "properties": {"sessionID": SID, "info": {"id": "m1", "role": "assistant"}}},
                {"type": "message.part.updated", "properties": {
                    "sessionID": SID, "part": {"id": "p1", "type": "text", "text": "〔question〕先确认教学目标。〔/question〕", "messageID": "m1"}}},
            ]
            body = "".join(f"data: {json.dumps(evt)}\n\n" for evt in events)
            route.fulfill(status=200, content_type="text/event-stream", headers={"Connection": "keep-alive"}, body=body)

        def handle_runs(route):
            if route.request.method == "POST":
                captured["posts"].append(json.loads(route.request.post_data or "{}"))
                route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))
                return
            latest = captured["posts"][-1] if captured["posts"] else None
            runs = [{
                "hex_id": latest["hex_id"], "mode": latest["mode"], "title": latest["title"],
                "status": latest["status"], "created_at": 1720000000000, "files": [],
            }] if latest else []
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"runs": runs}))

        page.route("**/api/agent/session", handle_session)
        page.route("**/api/agent/events", handle_events)
        page.route("**/api/agent/runs", handle_runs)
        page.route("**/api/agent/provider", lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps({"ok": True, "model": "opencodego/deepseek-v4-flash"})))

        page.goto(BASE)
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)

        # 填需求 → 开始追问
        page.locator("textarea.generate-composer-input").fill(REQUIREMENT)
        page.locator("button.generate-composer-primary").click()
        page.wait_for_timeout(800)

        # 生成未完成前（brainstorm 进行中），话题应已出现
        topic = page.locator(".generate-topic-item")
        try:
            topic.first.wait_for(state="visible", timeout=8000)
            check("话题立刻出现", True)
        except Exception:
            check("话题立刻出现", False, "8s 内未出现")

        check("POST runs 在完成前已被调用", len(captured["posts"]) >= 1)
        if captured["posts"]:
            rec = captured["posts"][0]
            check("首报 status = generating", rec["status"] == "generating", f"got={rec['status']}")
            check("首报 title = 需求开头临时标题", rec["title"] == "冒泡排序的交换次数", f"got={rec['title']}")
            check("首报 mode = elicit", rec["mode"] == "elicit")
            check("hex_id 16 位", len(rec.get("hex_id", "")) == 16)

        # 列表行状态点 = generating
        if topic.count():
            status_dot = topic.first.locator(".generate-topic-status")
            check("话题状态点 = generating", "generating" in (status_dot.get_attribute("class") or ""))
            check("话题标题显示", "冒泡排序的交换次数" in topic.first.inner_text())
            # generating 话题不可点（locked）
            check("generating 话题锁定不可点", "locked" in (topic.first.get_attribute("class") or ""))

        page.screenshot(path="scripts/frame_checks/topic_immediate.png")
        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
