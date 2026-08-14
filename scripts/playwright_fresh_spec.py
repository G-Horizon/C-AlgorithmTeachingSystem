"""复现：加载最新生成的插入排序产物（local/ea...，select 动作），尝试点击/拖拽，确认卡死。"""
import sys
from playwright.sync_api import sync_playwright

def dump(page, tag):
    p = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else "?"
    fb = page.locator(".rich-lab-feedback")
    fbt = repr(fb.inner_text()) if fb.count() else "-"
    hit = page.locator(".rich-seq-hit-target").count()
    succ = page.locator(".rich-feedback-success").count()
    retry = page.locator(".rich-feedback-retry").count()
    print(tag + ": prompt=" + repr(p) + " fb=" + fbt + " hit=" + str(hit) + " succ=" + str(succ) + " retry=" + str(retry))

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1500, "height": 1000})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    # 直接定位最新生成的产物
    url = "http://127.0.0.1:5173/interactive/agent-output?file=local/ea304127e91436dc/insertion-sort.ts"
    page.goto(url, wait_until="load", timeout=30000)
    page.wait_for_timeout(2500)
    dump(page, "初始 ready")

    b = page.locator(".agent-output-stage button:has-text('开始操作')").first
    if b.count() and b.is_visible():
        b.click()
    page.wait_for_timeout(1000)
    dump(page, "第一步(pick)")

    # 下一步到 compare 步（应显示"点它右移"）
    nb = page.locator(".agent-output-stage button[aria-label='下一步']")
    if nb.count():
        nb.click()
        page.wait_for_timeout(1000)
    dump(page, "第二步(compare)")

    # 尝试点击命中区（select 意图）
    hit = page.locator(".rich-seq-hit-target")
    if hit.count():
        box = hit.first.bounding_box()
        print("hit box:", box)
        page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
        page.wait_for_timeout(900)
        dump(page, "点击后")
        # 尝试拖拽
        sx, sy = box["x"] + box["width"]/2, box["y"] + box["height"]/2
        page.mouse.move(sx, sy); page.mouse.down()
        page.wait_for_timeout(100)
        page.mouse.move(sx + 160, sy, steps=12); page.wait_for_timeout(100)
        page.mouse.up()
        page.wait_for_timeout(900)
        dump(page, "拖拽后")

    print("console errors:", errors[:5])
    ctx.close(); browser.close()
