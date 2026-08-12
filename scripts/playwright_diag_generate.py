"""修复后验证 /generate：早期反馈、动态摘要、工具流、产物区。"""
import sys
from playwright.sync_api import sync_playwright

OUT = open("backend/.generate-diag2.txt", "w", encoding="utf-8")
def log(*a):
    line = " ".join(str(x) for x in a)
    print(line, flush=True)
    OUT.write(line + "\n")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto("http://127.0.0.1:5173/generate", wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    page.locator("input[name=lesson][value=insertion-sort]").check(force=True)
    page.wait_for_timeout(300)
    page.locator(".generate-start-button").click()
    page.wait_for_timeout(1000)

    for i in range(1, 29):  # 最多 280 秒
        page.wait_for_timeout(10000)
        step_cards = page.locator(".generate-step-card")
        lines = [f"=== {i*10}s ==="]
        for k in range(step_cards.count()):
            card = step_cards.nth(k)
            title = card.locator("strong").inner_text()
            summary = card.locator(".generate-step-summary").inner_text().strip()
            lines.append(f"  [{k}] {title}: {summary[:90]}")
        flow_count = page.locator(".agent-flow-item").count()
        # 工具流第一条详情
        first_detail = ""
        if flow_count > 0:
            it = page.locator(".agent-flow-item").first
            first_detail = it.inner_text().replace("\n", " ")[:60]
        lines.append(f"  flow={flow_count} first={first_detail}")
        log("\n".join(lines))
        status = page.locator(".generate-agent-status").inner_text().strip()
        if "生成完成" in status or "生成失败" in status:
            log("=== 结束:", status)
            break

    # 产物区（等 fetch 完成）
    page.wait_for_timeout(2000)
    log("=== 产物区 ===")
    out_block = page.locator(".generate-outputs")
    log("  outputs 块存在:", out_block.count() > 0)
    for f in page.locator(".generate-output-file").all_inner_texts():
        log("  file:", f)
    log("=== 工具流前 14 条 ===")
    items = page.locator(".agent-flow-item")
    for k in range(min(14, items.count())):
        it = items.nth(k)
        cls = it.get_attribute("class")
        txt = it.inner_text().replace("\n", " | ")[:100]
        log(f"  [{k}] {cls}: {txt}")
    log("=== console errors:", errors[:3])
    page.screenshot(path=".playwright-cli/diag2-final.png", full_page=True)
    ctx.close()
    browser.close()
    OUT.close()
