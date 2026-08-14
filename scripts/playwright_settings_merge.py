"""/generate 模型设置合并到 /settings 验证：
1. /settings 出现「模型设置（Agent 生成）」卡片：API Key / Base URL / 模型 / 保存 / 清除；
2. 保存 → POST /api/agent/provider 携带表单值 + localStorage 持久化；
3. /generate 侧栏不再有「模型设置」折叠块；
4. /generate 开始生成时 configureProvider 读取 localStorage 里的模型设置下发后端。
"""

import json
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173"
SID = "settings-test-session"
captured = {"provider_posts": []}


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})

        def handle_provider(route):
            captured["provider_posts"].append(json.loads(route.request.post_data or "{}"))
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "model": "anthropic/claude-sonnet-4-5"}))

        def handle_session(route):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "session_id": SID}))

        def handle_events(route):
            events = [
                {"type": "message.updated", "properties": {"sessionID": SID, "info": {"id": "m1", "role": "assistant"}}},
                {"type": "message.part.updated", "properties": {"sessionID": SID, "part": {"id": "p1", "type": "text", "text": "〔question〕先确认一下操作方式。〔/question〕", "messageID": "m1"}}},
                {"type": "session.idle", "properties": {"sessionID": SID}},
            ]
            body = "".join(f"data: {json.dumps(evt)}\n\n" for evt in events)
            route.fulfill(status=200, content_type="text/event-stream", headers={"Connection": "keep-alive"}, body=body)

        page.route("**/api/agent/provider", handle_provider)
        page.route("**/api/agent/session", handle_session)
        page.route("**/api/agent/events", handle_events)

        # ---- 1) /settings 出现模型设置卡片 ----
        page.goto(f"{BASE}/settings")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(600)
        card = page.locator("#settings-model-title")
        check("设置页出现模型设置卡片", card.count() == 1)
        check("卡片含三个字段", page.locator(".settings-field").count() == 3)
        check("含保存/清除按钮", page.locator(".settings-model-save").count() == 1 and page.locator(".settings-model-clear").count() == 1)

        # ---- 2) 填字段 → 保存 → POST + localStorage ----
        api_input = page.locator(".settings-field input[type=password]")
        model_input = page.locator(".settings-field input[placeholder*=opencodego]")
        api_input.fill("sk-test-123")
        model_input.fill("anthropic/claude-sonnet-4-5")
        page.locator(".settings-model-save").click()
        page.wait_for_timeout(600)
        check("保存后 POST provider", len(captured["provider_posts"]) >= 1)
        if captured["provider_posts"]:
            post = captured["provider_posts"][-1]
            check("POST 带 api_key", post.get("api_key") == "sk-test-123", f"got={post.get('api_key')}")
            check("POST 带 model", post.get("model") == "anthropic/claude-sonnet-4-5")
        check("保存提示出现", "模型已配置" in page.locator(".settings-model-msg").inner_text())
        saved = page.evaluate("() => localStorage.getItem('agent.provider.settings')")
        check("localStorage 持久化", saved and "sk-test-123" in saved)

        # 清除 → localStorage 清空 + 输入框清空
        page.locator(".settings-model-clear").click()
        page.wait_for_timeout(300)
        check("清除后 localStorage 清空", page.evaluate("() => !localStorage.getItem('agent.provider.settings')"))
        check("清除后输入框清空", api_input.input_value() == "")

        # 重新填一次（供 /generate 读取）
        api_input.fill("sk-test-456")
        model_input.fill("anthropic/claude-sonnet-4-5")

        # ---- 3) /generate 侧栏无模型设置折叠块 ----
        page.goto(f"{BASE}/generate")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(600)
        check("generate 侧栏无模型设置折叠", page.locator("button.generate-settings-toggle").count() == 0)
        check("generate 侧栏保留助手选择", page.locator(".generate-assistant-seg-btn").count() == 2)
        check("generate 侧栏保留历史话题", page.locator(".generate-topic-head strong").count() == 1)

        # ---- 4) 开始追问 → configureProvider 用 localStorage 值 ----
        page.locator("textarea.generate-composer-input").fill("## 目标课时\n冒泡排序互动实验。")
        page.locator("button.generate-composer-primary").click()
        page.wait_for_timeout(800)
        check("开始生成时 POST provider", len(captured["provider_posts"]) >= 2)
        if len(captured["provider_posts"]) >= 2:
            post = captured["provider_posts"][-1]
            check("configureProvider 用 localStorage 值", post.get("api_key") == "sk-test-456", f"got={post.get('api_key')}")
        # 追问首问出现（说明会话建立成功）
        try:
            page.wait_for_selector(".brainstorm-msg", timeout=20000)
            check("追问会话建立", True)
        except Exception:
            check("追问会话建立", False, "20s 内未见追问气泡")

        page.screenshot(path="scripts/frame_checks/settings_merge.png")
        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
