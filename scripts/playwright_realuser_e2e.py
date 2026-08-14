"""端到端：像真人一样只靠点击/拖拽，从第一步玩到 complete。不依赖'下一步'按钮（除非死路）。"""
import sys
from playwright.sync_api import sync_playwright

def walk(file, label):
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1500, "height": 1000})
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
        page.wait_for_timeout(2000)
        steps = 0
        clicks = 0
        drags = 0
        while steps < 120:
            pr = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
            if pr.startswith("完成") or "排好" in pr or "数完" in pr or "全部" in pr:
                print(f"[PASS] {label} 完成（点击{clicks} 拖拽{drags} 循环{steps}）errors={len(errors)}")
                return True
            hit = page.locator(".rich-seq-hit-target, .rich-grid-hit-target, .rich-graph-hit-target, .rich-table-hit-target, .rich-num-hit-target, .rich-recursion-hit-target")
            if hit.count() >= 1:
                box = hit.first.bounding_box()
                if box:
                    # 真人：先拖一下，拖不动就点
                    sx, sy = box["x"] + box["width"]/2, box["y"] + box["height"]/2
                    page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(60)
                    page.mouse.move(sx + 150, sy, steps=6); page.wait_for_timeout(60)
                    page.mouse.up(); page.wait_for_timeout(500)
                    drags += 1
                    pr2 = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
                    if pr2 == pr and not page.locator(".rich-feedback-retry").count():
                        # 拖拽无反应 → 点击
                        page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
                        page.wait_for_timeout(600)
                        clicks += 1
                    continue
            # 选择按钮
            cb = page.locator(".rich-seq-choice button, .rich-graph-choice button, .rich-table-choice button, .rich-interval-choice button")
            acted = False
            for i in range(cb.count()):
                if cb.nth(i).is_enabled():
                    try:
                        cb.nth(i).click(timeout=800)
                        page.wait_for_timeout(600)
                        acted = True
                        break
                    except Exception:
                        pass
            if acted:
                continue
            nb = page.locator("button[aria-label='下一步']")
            if nb.count() and nb.is_enabled():
                nb.click(); page.wait_for_timeout(500)
                continue
            b0 = page.locator("button:has-text('开始操作')").first
            if b0.count() and b0.is_visible():
                b0.click(); page.wait_for_timeout(600)
                continue
            print(f"[FAIL] {label} 无路可走@{steps}: {pr!r}")
            return False
        print(f"[FAIL] {label} 超时 errors={errors[:3]}")
        return False
    return False

ok = True
for f, label in [
    ("local/ea304127e91436dc/insertion-sort.ts", "ea304插入排序"),
    ("local/302969a3bae9e0dd/bfs-grid-reachable.ts", "用户BFS网格"),
    ("local/8ec397723d084f33/selection-sort.ts", "选择排序"),
]:
    ok = walk(f, label) and ok
sys.exit(0 if ok else 1)
