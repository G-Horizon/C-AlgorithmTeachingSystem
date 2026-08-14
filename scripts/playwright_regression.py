"""回归：faf196(swap/keep 拖拽) 与 注册 bubble-sort 仍能完整走通。自适应动作：优先拖拽命中区；失败则试选择区按钮。"""
import sys
from playwright.sync_api import sync_playwright

CASES = [
    ("faf196e19640a0d8/insertion-sort.ts", "插入"),
    ("insertion-sort-drag.ts", "插入"),
]
failures = []
def check(name, cond, detail=""):
    print(f"[{'OK' if cond else 'FAIL'}] {name} {detail}")
    if not cond: failures.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1500, "height": 1000})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    for file, _label in CASES:
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
        page.wait_for_timeout(2500)
        errors.clear()
        reached = False
        for step in range(70):
            p_ = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
            if p_.startswith("完成") or (page.locator(".rich-feedback-success").count() and "排好" in p_):
                reached = True
                break
            hit = page.locator(".rich-seq-hit-target")
            if hit.count() >= 1:
                box = hit.first.bounding_box()
                sx, sy = box["x"] + box["width"]/2, box["y"] + box["height"]/2
                page.mouse.move(sx, sy); page.mouse.down()
                page.wait_for_timeout(80)
                page.mouse.move(sx + 170, sy, steps=10)
                page.wait_for_timeout(80)
                page.mouse.up()
                page.wait_for_timeout(800)
                # 若拖拽 retry，改点选择区"交换左边"
                if page.locator(".rich-feedback-retry").count():
                    cb = page.locator(".rich-seq-choice button", has_text="交换")
                    if cb.count():
                        cb.click(); page.wait_for_timeout(800)
                continue
            cb = page.locator(".rich-seq-choice button")
            if cb.count() >= 2:
                if page.locator(".rich-feedback-retry").count():
                    cb.filter(has_text="保持不动").click()
                else:
                    cb.filter(has_text="交换").click()
                page.wait_for_timeout(800)
                continue
            nb = page.locator(".agent-output-stage button[aria-label='下一步']")
            if nb.count() and not nb.is_disabled():
                nb.click(); page.wait_for_timeout(600); continue
            b = page.locator(".agent-output-stage button:has-text('开始操作')").first
            if b.count() and b.is_visible():
                b.click(); page.wait_for_timeout(600); continue
            break
        check(f"{file}: 到达完成", reached)
        check(f"{file}: 无 console 报错", len(errors) == 0, str(errors[:3]))

    ctx.close(); browser.close()

print()
if failures:
    print("FAILED:", failures); sys.exit(1)
print("ALL PASS")
