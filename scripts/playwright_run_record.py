"""/generate 生成完成 → 历史话题落库 + 列表刷新（stub SSE，确定性）：
伪造一次完整 solve 生成（analyze→solve→design→produce→verify + 〔title〕），
等 runState.done 后断言：
  1. POST /api/agent/runs 被调用，title = 〔title〕 提取的短名，status=done；
  2. 话题列表 GET 再次触发，列表出现该话题；
  3. 侧栏话题行渲染出 LLM 短名。
"""

import json
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
SID = "run-test-session"

FLOW_TEXT = (
    "〔analyze〕要输出冒泡排序的交换次数\n"
    "〔analyze✓〕分析完成\n"
    "〔solve〕写 C++ 标准解\n"
    "〔solve✓〕完成\n"
    "〔design〕映射交互设计\n"
    "〔design✓〕完成\n"
    "〔produce〕产出 spec 文件\n"
    "〔produce✓〕完成\n"
    "〔verify〕校验通过\n"
    "〔verify✓〕自证 error 清零\n"
    "〔title〕冒泡排序的交换次数〔/title〕"
)


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    captured = {"posts": [], "gets": []}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})

        def handle_session(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "session_id": SID}))

        def handle_events(route):
            events = [
                {"type": "message.updated", "properties": {"sessionID": SID, "info": {"id": "m1", "role": "assistant"}}},
                {"type": "message.part.updated", "properties": {
                    "sessionID": SID, "part": {"id": "p1", "type": "text", "text": FLOW_TEXT, "messageID": "m1"}}},
                {"type": "session.idle", "properties": {"sessionID": SID}},
            ]
            body = "".join(f"data: {json.dumps(evt)}\n\n" for evt in events)
            route.fulfill(status=200, content_type="text/event-stream", headers={"Connection": "keep-alive"}, body=body)

        def handle_runs(route):
            if route.request.method == "POST":
                body = json.loads(route.request.post_data or "{}")
                captured["posts"].append(body)
                route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))
                return
            # GET：返回最近一次 POST 的记录（若无则空）
            latest = captured["posts"][-1] if captured["posts"] else None
            runs = [{
                "hex_id": latest["hex_id"], "mode": latest["mode"], "title": latest["title"],
                "status": latest["status"], "created_at": 1720000000000,
                "files": [f"local/{latest['hex_id']}/bubble-sort.ts"],
            }] if latest else []
            captured["gets"].append(len(runs))
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"runs": runs}))

        page.route("**/api/agent/session", handle_session)
        page.route("**/api/agent/events", handle_events)
        page.route("**/api/agent/runs", handle_runs)
        page.route("**/api/agent/outputs", lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps({"dir": "x", "files": []})))
        page.route("**/api/agent/logs", lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps({"exists": False})))

        page.goto(BASE)
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)

        # 先切到习题求解（solve 直接走五步生成），选第一道例题
        page.locator(".generate-assistant-seg-btn", has_text="习题求解").click()
        page.wait_for_timeout(300)
        # 填需求再开始（composer 输入在 solve 模式被禁用，直接点开始生成按钮路径）
        start = page.locator("button.generate-composer-primary")
        # solve 模式：composer 的"开始生成"按钮
        page.wait_for_timeout(300)
        if start.is_enabled():
            start.click()
        else:
            # solve 下可能另有开始按钮
            page.locator(".generate-composer-primary").click()

        # 等生成完成（五步卡 done / 完成提示出现）
        try:
            page.wait_for_function(
                """() => {
                  const el = document.querySelector('.generate-finish');
                  return el && el.innerText.includes('生成完成');
                }""",
                timeout=30000,
            )
            check("五步生成到完成", True)
        except Exception as exc:
            check("五步生成到完成", False, f"{str(exc)[:100]}")

        page.wait_for_timeout(800)

        # 断言 POST runs 记录
        check("POST /api/agent/runs 被调用", len(captured["posts"]) >= 1)
        if captured["posts"]:
            rec = captured["posts"][-1]
            check("记录 title = LLM 短名", rec["title"] == "冒泡排序的交换次数", f"got={rec['title']}")
            check("记录 status = done", rec["status"] == "done", f"got={rec['status']}")
            check("记录 mode = solve", rec["mode"] == "solve", f"got={rec['mode']}")
            check("hex_id 非空", len(rec.get("hex_id", "")) == 16, f"got={rec.get('hex_id')}")

        # 话题列表刷新（done 后 effect 会再 GET 一次）
        check("done 后重新拉取话题列表", len(captured["gets"]) >= 2, f"gets={len(captured['gets'])}")
        page.wait_for_timeout(600)
        topic = page.locator(".generate-topic-item")
        check("话题行出现", topic.count() >= 1)
        if topic.count():
            check("话题行显示 LLM 短名", "冒泡排序的交换次数" in topic.first.inner_text())
            # 点话题行 → 跳产物页
            topic.first.click()
            page.wait_for_timeout(2500)
            check("点击话题跳转产物页", "/interactive/agent-output" in page.url, page.url)

        page.screenshot(path="scripts/frame_checks/run_record_flow.png")
        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
