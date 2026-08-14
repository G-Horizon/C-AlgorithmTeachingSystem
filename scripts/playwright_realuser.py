"""模拟真人：打开产物页，直接用鼠标点击柱体/命中区，检查是否真的有交互反馈（而不是靠自动推进）。"""
import sys
from playwright.sync_api import sync_playwright

SPECS = [
    "local/ea304127e91436dc/insertion-sort.ts",  # 用户可能看到的插入排序
    "local/302969a3bae9e0dd/bfs-grid-reachable.ts",  # 用户最新生成
]

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1500, "height": 1000})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    for file in SPECS:
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
        page.wait_for_timeout(2200)
        print(f"\n=== {file} ===")
        pr = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else "?"
        print("初始提示:", repr(pr))

        # 真人操作：先点"开始操作"（如果 ready 步），然后点柱体
        b0 = page.locator("button:has-text('开始操作')").first
        if b0.count() and b0.is_visible():
            b0.click(); page.wait_for_timeout(700)
            print("点了开始操作 →", repr(page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else "?"))

        # 找命中区并点击
        hit = page.locator(".rich-seq-hit-target, .rich-grid-hit-target, .rich-graph-hit-target, .rich-table-hit-target, .rich-num-hit-target")
        print("命中区数量:", hit.count())
        if hit.count() >= 1:
            box = hit.first.bounding_box()
            print("命中区位置:", box)
            page.mouse.move(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
            page.wait_for_timeout(100)
            page.mouse.down()
            page.wait_for_timeout(200)
            print("按下后 dragging 类:", page.locator(".rich-seq-hit-target.dragging").count())
            page.mouse.move(box["x"] + box["width"]/2 + 150, box["y"] + box["height"]/2, steps=10)
            page.wait_for_timeout(200)
            page.mouse.up()
            page.wait_for_timeout(700)
            fb = page.locator(".rich-lab-feedback").inner_text() if page.locator(".rich-lab-feedback").count() else "(无)"
            pr2 = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else "?"
            print("拖拽后提示:", repr(pr2))
            print("反馈区:", repr(fb))
            print("是否推进:", "OK" if pr2 != pr else "NO-CHANGE")
        print("console errors:", errors[:3])
        errors.clear()
    ctx.close(); b.close()
