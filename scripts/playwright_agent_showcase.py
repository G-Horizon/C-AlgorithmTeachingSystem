"""把 agent 生成的 5 个插入排序 spec 逐个粘贴到 SpecLab，渲染关键步并截图。"""
import json, sys, os
from playwright.sync_api import sync_playwright

SPECS = ["insertion-sort", "insertion-sort-card", "insertion-sort-lab", "insertion-sort-poker", "insertion-sort-hand"]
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

    page.goto("http://127.0.0.1:5173/interactive/spec-lab", wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    check("spec-lab loaded", page.locator("h2", has_text="Spec 校验台").count() == 1)

    for spec in SPECS:
        errors.clear()
        jpath = f"backend/.agent-specs/{spec}.json"
        spec_json = open(jpath, encoding="utf-8").read()
        page.locator(".spec-lab-textarea").fill(spec_json)
        page.locator(".spec-lab-check-btn").click()
        page.wait_for_timeout(1500)
        body = page.locator(".spec-lab-paste").inner_text()
        ok = "通过" in body or "error 0" in body
        check(f"{spec}: 校验", ok)
        if not ok:
            continue

        canvas = page.locator(".spec-lab-preview canvas")
        check(f"{spec}: canvas", canvas.count() >= 1)

        # 关键步截图：ready 态先截一张
        try:
            page.locator(".spec-lab-preview").screenshot(path=f".playwright-cli/{spec}-ready.png")
        except Exception as e:
            print("  ready shot fail", str(e)[:60])

        # 循环 resolve/next 直到 complete 或超时
        MAX = 40
        reached_complete = False
        for _ in range(MAX):
            page_text = page.locator(".spec-lab-preview").inner_text()
            if "全部从小到大" in page_text or "排好" in page_text or "完成" in page_text:
                reached_complete = True
                break
            # 1) 选择区动作：优先"交换左边"（对插入排序正确动作），否则"保持不动"
            action_taken = False
            choice_btns = page.locator(".rich-seq-choice button")
            if choice_btns.count() >= 2:
                texts = [choice_btns.nth(i).inner_text() for i in range(choice_btns.count())]
                idx = 1 if any("交换" in t for t in texts) else 0
                try:
                    choice_btns.nth(idx).click()
                    page.wait_for_timeout(550)
                    action_taken = True
                except Exception:
                    pass
            if not action_taken:
                nb = page.locator(".spec-lab-preview button", has_text="下一步").first
                if nb.count() > 0 and nb.is_visible():
                    try:
                        nb.click()
                        page.wait_for_timeout(400)
                        action_taken = True
                    except Exception:
                        pass
            if not action_taken:
                # 兜底：开始操作 / 观看演示
                for label in ["开始操作", "观看演示"]:
                    b = page.locator(".spec-lab-preview button", has_text=label).first
                    if b.count() > 0 and b.is_visible():
                        b.click()
                        page.wait_for_timeout(600)
                        action_taken = True
                        break
            if not action_taken:
                break
            # 中间阶段截图（pass 步附近）
            if _ in (8, 14):
                try:
                    page.locator(".spec-lab-preview").screenshot(path=f".playwright-cli/{spec}-mid{_}.png")
                except Exception:
                    pass
        check(f"{spec}: 到达完成", reached_complete)
        if reached_complete:
            try:
                page.locator(".spec-lab-preview").screenshot(path=f".playwright-cli/{spec}-complete.png")
            except Exception:
                pass

        # 校验通过后点"恢复示例"避免下次校验残留（text 会重置）
        rb = page.locator(".spec-lab-reset-btn")
        if rb.count() > 0:
            rb.click()
            page.wait_for_timeout(400)

    check("全流程无 console 报错", len(errors) == 0, str(errors[:2]))
    ctx.close()
    browser.close()

print()
if failures:
    print(f"FAILED: {failures}")
    sys.exit(1)
print("ALL PASS")
