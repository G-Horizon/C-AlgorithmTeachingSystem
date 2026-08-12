"""真实浏览器驱动 /generate 点击"开始生成"，持续采样呈现效果。"""
import sys, time
from playwright.sync_api import sync_playwright

failures = []
def check(name, cond, detail=""):
    print(f"[{'OK' if cond else 'FAIL'}] {name} {detail}")
    if not cond: failures.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto("http://127.0.0.1:5173/generate", wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    check("页面加载", page.locator("h2", has_text="动画生成控制台").count() == 1)

    # 选择插入排序（待生成）
    page.locator("input[name=lesson][value=insertion-sort]").check(force=True)
    page.wait_for_timeout(300)

    # 点开始生成
    start_btn = page.locator(".generate-start-button")
    check("开始生成按钮存在", start_btn.count() == 1)
    start_btn.click()
    page.wait_for_timeout(1500)

    # 采样：每 10 秒记录一次面板状态，持续最多 150 秒
    for i in range(15):
        page.wait_for_timeout(10000)
        status_el = page.locator(".generate-agent-status").inner_text()
        step_cards = page.locator(".generate-step-card")
        states = []
        for k in range(step_cards.count()):
            card = step_cards.nth(k)
            cls = card.get_attribute("class")
            title = card.locator("strong").inner_text()
            st = "running" if "running" in cls else ("done" if "done" in cls else "pending")
            states.append(f"{title}:{st}")
        print(f"[{i+1}*10s] {status_el.strip()} | {' '.join(states)}", flush=True)
        # 每 30 秒截一张
        if (i + 1) % 3 == 0:
            page.screenshot(path=f".playwright-cli/live-{i+1}.png", full_page=True)
        # 是否完成
        if "生成完成" in status_el or "生成失败" in status_el:
            break

    # 结束态详情
    print("=== 结束态 ===")
    try:
        print("status:", page.locator(".generate-agent-status").inner_text().strip())
    except Exception:
        pass
    try:
        flow_count = page.locator(".agent-flow-item").count()
        print("工具流条数:", flow_count)
    except Exception:
        pass
    try:
        outs = page.locator(".generate-output-file").all_inner_texts()
        print("产物:", outs)
    except Exception:
        pass
    page.screenshot(path=".playwright-cli/live-final.png", full_page=True)
    check("全程无 console 报错", len(errors) == 0, str(errors[:3]))
    ctx.close()
    browser.close()

print()
if failures:
    print(f"FAILED: {failures}")
    sys.exit(1)
print("ALL PASS")
