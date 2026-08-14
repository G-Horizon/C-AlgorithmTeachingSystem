"""端到端：把最新生成的插入排序产物完整走一遍（按每步 message 决定动作），确认能到 complete。"""
import sys
from playwright.sync_api import sync_playwright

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

    url = "http://127.0.0.1:5173/interactive/agent-output?file=local/ea304127e91436dc/insertion-sort.ts"
    page.goto(url, wait_until="load", timeout=30000)
    page.wait_for_timeout(2500)

    def prompt():
        return page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""

    def is_complete():
        return "完成" in prompt() or page.locator(".rich-feedback-success").count() > 0 and "完成" in page.locator(".rich-lab-feedback").inner_text()

    # 前进直到 complete
    MAX = 60
    reached = False
    actions_taken = {"click": 0, "keep": 0, "swap": 0, "next": 0}
    for step in range(MAX):
        p_ = prompt()
        if p_.startswith("完成") or "全部" in p_ and "排好" in p_ and page.locator(".rich-seq-hit-target").count() == 0:
            reached = True
            print(f"到达完成（第 {step} 次循环）")
            break
        hit = page.locator(".rich-seq-hit-target")
        choices = page.locator(".rich-seq-choice button")
        if hit.count() >= 1 and ("点" in p_):
            box = hit.first.bounding_box()
            page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
            page.wait_for_timeout(750)
            actions_taken["click"] += 1
            continue
        if choices.count() >= 2:
            texts = [x.inner_text() for x in choices.all()]
            if any("保持" in t for t in texts) and ("停" in p_ or "不大" in p_ or "排好" in p_):
                choices.filter(has_text="保持不动").click()
                actions_taken["keep"] += 1
            else:
                choices.filter(has_text="交换").click()
                actions_taken["swap"] += 1
            page.wait_for_timeout(750)
            continue
        nb = page.locator(".agent-output-stage button[aria-label='下一步']")
        if nb.count() and not nb.is_disabled():
            nb.click()
            page.wait_for_timeout(550)
            actions_taken["next"] += 1
            continue
        # 兜底：开始操作
        b = page.locator(".agent-output-stage button:has-text('开始操作')").first
        if b.count() and b.is_visible():
            b.click()
            page.wait_for_timeout(600)
            actions_taken["next"] += 1
            continue
        print("无可用动作，停在第", step, "prompt=", repr(p_))
        break

    check("到达完成", reached, f"actions={actions_taken}")
    check("无 console 报错", len(errors) == 0, str(errors[:3]))
    if reached:
        page.locator(".agent-output-stage").screenshot(path=".playwright-cli/fresh-spec-complete.png")
    else:
        page.locator(".agent-output-stage").screenshot(path=".playwright-cli/fresh-spec-stuck.png")

    ctx.close(); browser.close()

print()
if failures:
    print("FAILED:", failures)
    sys.exit(1)
print("ALL PASS")
