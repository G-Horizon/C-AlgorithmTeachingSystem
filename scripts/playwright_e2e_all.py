"""全量 E2E：逐个加载 agent-output 产物，自适应驱动到 complete。
按状态指纹选择动作；retry 时旋转到下一个选择按钮；绝不主动开始自动演示。"""
import sys
from playwright.sync_api import sync_playwright

SPECS = [
    "a135593cb186df1a/bfs-grid-reachable.ts", "bfs-grid-reachable.ts",
    "bubble-sort-count.ts", "bubble-sort-swap-count.ts", "bubble-sort-swap-output.ts", "bubble-sort-total-swaps.ts",
    "faf196e19640a0d8/insertion-sort.ts", "greedy-activity-max-count.ts", "greedy-activity-selection.ts",
    "insertion-sort-card.ts", "insertion-sort-cardsort.ts", "insertion-sort-deal.ts", "insertion-sort-deck.ts",
    "insertion-sort-demo.ts", "insertion-sort-drag.ts", "insertion-sort-dragshift.ts", "insertion-sort-draw.ts",
    "insertion-sort-drill.ts", "insertion-sort-fan.ts", "insertion-sort-grow.ts", "insertion-sort-hand.ts",
    "insertion-sort-insert-left.ts", "insertion-sort-insert.ts", "insertion-sort-insertion.ts",
    "insertion-sort-key.ts", "insertion-sort-keycard.ts", "insertion-sort-lab.ts", "insertion-sort-leftzone.ts",
    "insertion-sort-pick.ts", "insertion-sort-place.ts", "insertion-sort-play.ts", "insertion-sort-pocket.ts",
    "insertion-sort-poker-hand.ts", "insertion-sort-poker-insert.ts", "insertion-sort-poker-shift.ts",
    "insertion-sort-poker.ts", "insertion-sort-sequence.ts", "insertion-sort-slide-insert.ts", "insertion-sort-slide.ts",
    "insertion-sort-slot.ts", "insertion-sort-sorted-left.ts", "insertion-sort-sorted-zone.ts",
    "insertion-sort-sortedkey.ts", "insertion-sort-sortedto.ts", "insertion-sort-spec.ts", "insertion-sort.ts",
    "local/ea304127e91436dc/insertion-sort.ts", "local/8ec397723d084f33/selection-sort.ts", "sum-loop.ts",
]
HIT = ".rich-seq-hit-target, .rich-graph-hit-target, .rich-table-hit-target, .rich-grid-hit-target, .rich-recursion-hit-target, .rich-num-hit-target"
CHOICE = ".rich-seq-choice button, .rich-graph-choice button, .rich-table-choice button, .rich-interval-choice button, .rich-recursion-choice button"

failures = []
def check(name, cond, detail=""):
    if not cond:
        failures.append(f"{name} :: {detail}")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1500, "height": 1000})
    page = ctx.new_page()

    for file in SPECS:
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
        page.wait_for_timeout(1800)
        if page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail").count():
            check(file, False, "加载失败: " + page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail").first.inner_text()[:60])
            continue

        def fp():
            pr = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
            fb = page.locator(".rich-lab-feedback").inner_text() if page.locator(".rich-lab-feedback").count() else ""
            return (pr, fb)

        def is_complete():
            pr, _ = fp()
            return pr.startswith("完成") or "排好" in pr or "排啦" in pr or "全部" in pr
        reached = False
        last_btn = -1   # 上次点击的选择按钮下标；retry 时旋转到下一个
        for step in range(240):
            if is_complete():
                reached = True
                break
            before = fp()
            acted = False

            # 1) 若在自动演示（上一轮误启动/上一步自动播放），先暂停
            if page.locator("button[aria-label='暂停演示']").count():
                try:
                    page.locator("button[aria-label='暂停演示']").first.click(timeout=800)
                    acted = True
                except Exception:
                    pass
            # 1) 开始操作（ready 步的第一步；只在没有命中区/选择按钮时点，避免覆盖交互）
            b0 = page.locator("button:has-text('开始操作')").first
            if not acted and b0.count() and b0.is_visible() and b0.is_enabled():
                try:
                    b0.click(timeout=800); acted = True
                except Exception:
                    pass
            # 2) 命中区：点击
            hit = page.locator(HIT)
            if not acted and hit.count() >= 1:
                box = hit.first.bounding_box()
                if box:
                    try:
                        page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
                        acted = True
                    except Exception:
                        pass
            # 3) 选择按钮：retry 时从 last_btn+1 开始试
            cb = page.locator(CHOICE)
            if not acted and cb.count() >= 1:
                retrying = page.locator(".rich-feedback-retry").count() > 0
                start = (last_btn + 1) % cb.count() if retrying else 0
                for k in range(cb.count()):
                    idx = (start + k) % cb.count()
                    btn = cb.nth(idx)
                    if not btn.is_enabled():
                        continue
                    try:
                        btn.click(timeout=800)
                        acted = True
                        last_btn = idx
                        break
                    except Exception:
                        pass
            # 4) 拖拽命中区（右/左）
            if not acted and hit.count() >= 1:
                box = hit.first.bounding_box()
                if box:
                    sx, sy = box["x"] + box["width"]/2, box["y"] + box["height"]/2
                    try:
                        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(50)
                        page.mouse.move(sx + 170, sy, steps=6); page.wait_for_timeout(50)
                        page.mouse.up(); acted = True
                    except Exception:
                        pass
            # 5) 下一步
            nb = page.locator("button[aria-label='下一步']")
            if not acted and nb.count() and nb.is_enabled():
                try:
                    nb.click(timeout=800); acted = True
                except Exception:
                    pass
            # 6) 开始操作（只进不播）
            b = page.locator("button:has-text('开始操作')").first
            if not acted and b.count() and b.is_visible() and b.is_enabled():
                try:
                    b.click(timeout=800); acted = True
                except Exception:
                    pass
            if not acted:
                break
            page.wait_for_timeout(650)
            after = fp()
            if after == before and page.locator(".rich-feedback-retry").count() == 0:
                # 点命中区可能因 click 无效果，补一次左拖
                hit = page.locator(HIT)
                if hit.count() >= 1:
                    box = hit.first.bounding_box()
                    if box:
                        sx, sy = box["x"] + box["width"]/2, box["y"] + box["height"]/2
                        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(50)
                        page.mouse.move(sx - 170, sy, steps=6); page.wait_for_timeout(50)
                        page.mouse.up(); page.wait_for_timeout(650)

        check(file, reached, f"stall@'{before[0][:36]}'")

    ctx.close(); browser.close()

print(f"共 {len(SPECS)} 个产物")
if failures:
    print("FAILED:")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("ALL PASS")
