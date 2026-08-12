"""验证卡片式执行细节：状态徽章、卡片、展开、reasoning。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from playwright.sync_api import sync_playwright

OUT = open("backend/.card-check.txt", "w", encoding="utf-8")
def log(*a):
    line = " ".join(str(x) for x in a)
    print(line, flush=True)
    OUT.write(line + "\n")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    page.goto("http://localhost:5173/generate", wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    page.locator("input[name=lesson][value=insertion-sort]").check(force=True)
    page.locator(".generate-start-button").click()

    for i in range(8):
        page.wait_for_timeout(10000)
        cards = page.locator(".agent-tool-card").count()
        badges = page.locator(".agent-tool-status").count()
        badge_ok = page.locator(".agent-tool-status.done").count()
        badge_run = page.locator(".agent-tool-status.running").count()
        reasoning = page.locator(".agent-tool-card.kind-reasoning").count()
        head_badges = page.locator(".agent-flow-head-badge").count()
        log(f"[{(i+1)*10}s] 卡片={cards} 徽章={badges}(完成{badge_ok}/运行{badge_run}) reasoning卡={reasoning} 头部统计={head_badges}")
        status = page.locator(".generate-agent-status").inner_text().strip()
        if "生成完成" in status or "生成失败" in status:
            break

    # 展开一个 reasoning 卡看样式
    r_card = page.locator(".agent-tool-card.kind-reasoning .agent-tool-head").first
    if r_card.count() > 0:
        r_card.click()
        page.wait_for_timeout(400)
        r_out = page.locator(".agent-tool-card.kind-reasoning .agent-tool-output").first
        log("reasoning 展开(前80):", repr(r_out.inner_text()[:80]) if r_out.count() > 0 else "无")
    # 展开一个 shell 卡
    s_card = page.locator(".agent-tool-card.kind-shell .agent-tool-head").first
    if s_card.count() > 0:
        s_card.click()
        page.wait_for_timeout(400)
        s_out = page.locator(".agent-tool-card.kind-shell .agent-tool-output").first
        log("shell 展开(前80):", repr(s_out.inner_text()[:80]) if s_out.count() > 0 else "无")
        bash_sections = page.locator(".agent-tool-section-label").count()
        log("bash 分段标题数:", bash_sections)

    page.screenshot(path=".playwright-cli/card-check.png", full_page=True)
    log("console errors:", errors[:3])
    ctx.close()
    browser.close()
    OUT.close()
