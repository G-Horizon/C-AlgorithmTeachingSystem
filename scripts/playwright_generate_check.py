"""/generate 页桌面 + 移动端回归：Agent 面板渲染、模式切换、五步卡、设置面板。

后端(8000)已在运行；本脚本只等前端(5173)。
"""
import sys
import time

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
failures = []


def check(name, cond, detail=""):
    tag = "OK" if cond else "FAIL"
    print(f"[{tag}] {name} {detail}")
    if not cond:
        failures.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    # ---- 桌面 ----
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    console_errors = []
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda err: console_errors.append(str(err)))

    page.goto(BASE, wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    check("desktop: 页面标题", page.locator("h2", has_text="动画生成控制台").count() == 1)
    # 动态步骤：未点击生成时显示占位卡（1张），不再写死 5 张灰卡
    check("desktop: 步骤区占位卡", page.locator(".generate-step-card.generate-step-waiting").count() == 1)
    check("desktop: 执行面板存在", page.locator(".generate-agent").count() == 1)
    check("desktop: 工具流空态", page.locator(".agent-flow-empty").count() == 1)

    # 模式切换 elicit -> solve（占位卡仍在，无 5 张灰卡）
    page.locator("input[name=agent-mode][value=solve]").check(force=True)
    page.wait_for_timeout(400)
    waiting_after_switch = page.locator(".generate-step-card.generate-step-waiting").count()
    check("desktop: 切换模式后仍为占位卡", waiting_after_switch == 1, str(waiting_after_switch))

    # 切回 elicit
    page.locator("input[name=agent-mode][value=elicit]").check(force=True)
    page.wait_for_timeout(300)

    # 设置面板展开
    page.locator(".generate-settings-toggle").click()
    page.wait_for_timeout(300)
    check("desktop: 设置面板", page.locator(".generate-settings input").count() == 3)

    # 课时切换
    page.locator("input[name=lesson][value=merge-sort]").check(force=True)
    page.wait_for_timeout(300)
    target = page.locator(".generate-side").inner_text()
    check("desktop: 切换课时", "归并排序" in target)

    page.screenshot(path=".playwright-cli/generate-desktop.png", full_page=True)
    check("desktop: 无 console 报错", len(console_errors) == 0, str(console_errors[:3]))
    ctx.close()

    # ---- 移动端 ----
    mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    mpage = mctx.new_page()
    m_errors = []
    mpage.on("console", lambda msg: m_errors.append(msg.text) if msg.type == "error" else None)
    mpage.on("pageerror", lambda err: m_errors.append(str(err)))
    mpage.goto(BASE, wait_until="load", timeout=30000)
    mpage.wait_for_timeout(1500)
    check("mobile: 页面标题", mpage.locator("h2", has_text="动画生成控制台").count() == 1)
    check("mobile: 占位卡", mpage.locator(".generate-step-card.generate-step-waiting").count() == 1)
    # 单列堆叠（<860px grid-template-columns:1fr），无横向滚动
    side_box = mpage.locator(".generate-side").bounding_box()
    agent_box = mpage.locator(".generate-agent").bounding_box()
    stacked = side_box and agent_box and abs(side_box["x"] - agent_box["x"]) < 4
    check("mobile: 单列堆叠布局", stacked)
    check("mobile: 设置面板可交互", mpage.locator(".generate-settings-toggle").is_visible())
    mpage.screenshot(path=".playwright-cli/generate-mobile.png", full_page=True)
    check("mobile: 无 console 报错", len(m_errors) == 0, str(m_errors[:3]))
    mctx.close()

    browser.close()

print()
if failures:
    print(f"FAILED: {len(failures)} -> {failures}")
    sys.exit(1)
print("ALL PASS")
