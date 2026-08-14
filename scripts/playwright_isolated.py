"""测试用户通过 /generate 生成的所有隔离产物（local/*/）是否能完整交互。
模拟真实用户路径：打开产物交互页 → 操作 → 到 complete。"""
import sys
from playwright.sync_api import sync_playwright

# 本机隔离产物（用户/测试生成）
SPECS = [
    "local/ea304127e91436dc/insertion-sort.ts",
    "local/8ec397723d084f33/selection-sort.ts",
    "local/302969a3bae9e0dd/bfs-grid-reachable.ts",
]
HIT = ".rich-seq-hit-target, .rich-graph-hit-target, .rich-table-hit-target, .rich-grid-hit-target, .rich-recursion-hit-target, .rich-num-hit-target"
CHOICE = ".rich-seq-choice button, .rich-graph-choice button, .rich-table-choice button, .rich-interval-choice button, .rich-recursion-choice button"

failures = []
def check(name, cond, detail=""):
    print(f"[{'OK' if cond else 'FAIL'}] {name} {detail}")
    if not cond: failures.append(name + " :: " + detail)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1500, "height": 1000})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    for file in SPECS:
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
        page.wait_for_timeout(2000)
        if page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail").count():
            check(file, False, "加载失败: " + page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail").first.inner_text()[:70])
            continue
        def fp():
            pr = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
            fb = page.locator(".rich-lab-feedback").inner_text() if page.locator(".rich-lab-feedback").count() else ""
            return pr + "|" + fb
        reached = False
        last = ""
        stall = 0
        for step in range(100):
            f = fp()
            if f == last: stall += 1
            else: stall = 0; last = f
            if stall > 5:
                break
            if f.startswith("完成") or "排好" in f.split("|")[0] or "数完" in f or "全部" in f.split("|")[0]:
                reached = True
                break
            hit = page.locator(HIT)
            if hit.count() >= 1:
                box = hit.first.bounding_box()
                if box:
                    page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
                    page.wait_for_timeout(600)
                    continue
            cb = page.locator(CHOICE)
            enabled = [cb.nth(i) for i in range(cb.count()) if cb.nth(i).is_enabled()]
            if enabled:
                try: enabled[0].click(timeout=1000); page.wait_for_timeout(600); continue
                except Exception: pass
            nb = page.locator("button[aria-label='下一步']")
            if nb.count() and nb.is_enabled():
                nb.click(); page.wait_for_timeout(550); continue
            b0 = page.locator("button:has-text('开始操作')").first
            if b0.count() and b0.is_visible():
                b0.click(); page.wait_for_timeout(600); continue
            break
        check(file, reached, f"stall@'{last[:40]}'")
        check(file + " console", len(errors) == 0, str(errors[:2]))
        errors.clear()

    ctx.close(); browser.close()

print()
if failures:
    print("FAILED:")
    for f in failures: print("  -", f)
    sys.exit(1)
print("ALL PASS")
