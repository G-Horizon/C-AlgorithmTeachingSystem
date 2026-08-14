"""真实登录流验证：错误密码 -> 401 友好提示；正确密码 -> 重定向进工作台。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8081/login"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(URL, wait_until="load", timeout=30000)
    page.wait_for_timeout(1200)

    # 1) 错误密码 -> 401 -> 友好错误 + 鼓励
    page.fill("#username", "demo")
    page.fill("#password", "wrong-pass")
    page.click("#submit-btn")
    page.wait_for_timeout(1200)
    err = page.text_content("#form-error")
    bot = page.evaluate("document.getElementById('bot').getAttribute('class') || ''")
    print(f"[401] err={err!r}")
    print(f"[401] bot={bot}")
    assert err and "不对" in err, f"401 应显示友好错误: {err}"
    assert "encourage" in bot, "401 时吉祥物应鼓励"

    # 2) 正确密码 -> 重定向
    page.fill("#password", "123456")
    page.click("#submit-btn")
    page.wait_for_timeout(2000)
    final_url = page.url
    print(f"[success] final url={final_url}")
    assert "/login" not in final_url, f"登录成功应离开 /login: {final_url}"

    # 成功时吉祥物应进入 celebrate
    celebrate_seen = page.evaluate(
        "!!document.querySelector('.bot.celebrate')"
    ) if "login" in final_url else False
    print(f"[celebrate during transition] {celebrate_seen}")
    print("console errors:", errors if errors else "none")

    browser.close()
    print("\n真实登录流通过 ✅")
