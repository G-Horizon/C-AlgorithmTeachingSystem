"""验证新登录页（8081 实例）：截图 + 程序化布局/主题/交互检查。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent / "login-shots"
OUT.mkdir(exist_ok=True)
URL = "http://127.0.0.1:8081/login"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    def new_page(width, height):
        ctx = browser.new_context(viewport={"width": width, "height": height})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        return page, errors

    def check_layout(page, label):
        """溢出 + 关键元素可见性检查。"""
        data = page.evaluate("""() => {
          const r = {};
          r.scrollW = document.documentElement.scrollWidth;
          r.viewW = window.innerWidth;
          r.hasHScroll = r.scrollW > r.viewW + 1;
          const q = (s) => { const el = document.querySelector(s); return el ? (() => {
            const b = el.getBoundingClientRect();
            return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) };
          })() : null; };
          r.card = q('.login-card');
          r.bot = q('.bot');
          r.speech = q('.bot-speech');
          r.btn = q('.submit-btn');
          r.themeToggle = q('.theme-toggle');
          r.decorBars = document.querySelectorAll('.bar-group').length;
          r.decorGlyphs = document.querySelectorAll('.code-glyph').length;
          r.blobs = document.querySelectorAll('.blob').length;
          r.theme = document.documentElement.dataset.theme;
          const btnBg = getComputedStyle(document.querySelector('.submit-btn')).backgroundImage;
          r.btnGradient = btnBg.includes('gradient');
          return r;
        }""")
        print(f"[{label}] {data}")
        assert not data["hasHScroll"], f"{label}: 页面出现水平滚动!"
        assert data["card"] and data["card"]["visible"], f"{label}: 卡片不可见"
        assert data["bot"] and data["bot"]["visible"], f"{label}: 吉祥物不可见"
        btn_min = 280 if label.startswith("mobile") else 320
        assert data["btn"]["w"] >= btn_min, f"{label}: 按钮过窄 {data['btn']}"
        return data

    # 1) 浅色桌面
    page, errs = new_page(1440, 950)
    page.goto(URL, wait_until="load", timeout=30000)
    page.wait_for_timeout(1700)
    page.screenshot(path=str(OUT / "light-desktop.png"))
    check_layout(page, "light-desktop")
    print("  console errors:", errs if errs else "none")

    # 2) 暗色桌面（跟随 SPA 主题）
    page.evaluate("localStorage.setItem('algorithm-learning:settings:v1', JSON.stringify({theme:'dark'}))")
    page.reload(wait_until="load")
    page.wait_for_timeout(1700)
    page.screenshot(path=str(OUT / "dark-desktop.png"))
    d = check_layout(page, "dark-desktop")
    assert d["theme"] == "dark", "暗色主题未生效!"
    print("  console errors:", errs if errs else "none")

    # 3) 主题切换按钮
    page.wait_for_selector("#theme-toggle", state="visible", timeout=5000)
    page.click("#theme-toggle")
    page.wait_for_timeout(500)
    theme = page.evaluate("document.documentElement.dataset.theme")
    stored = page.evaluate("localStorage.getItem('algorithm-learning:settings:v1')")
    print(f"[toggle] theme -> {theme}, stored -> {stored}")
    assert theme == "light", "主题切换未生效!"
    assert "light" in stored, "主题未写回 localStorage!"

    # 4) 移动端 390x844
    page2, errs2 = new_page(390, 844)
    page2.goto(URL, wait_until="load", timeout=30000)
    page2.wait_for_timeout(1700)
    page2.screenshot(path=str(OUT / "mobile.png"))
    m = check_layout(page2, "mobile")
    assert m["card"]["w"] <= 390, f"移动端卡片超宽 {m['card']}"
    print("  mobile console errors:", errs2 if errs2 else "none")

    # 5) 错误反馈：空表单 -> 友好错误 + 鼓励 + 抖动
    page3, errs3 = new_page(1440, 950)
    page3.goto(URL, wait_until="load", timeout=30000)
    page3.wait_for_timeout(1300)
    page3.click("#submit-btn")
    page3.wait_for_timeout(650)
    page3.screenshot(path=str(OUT / "empty-error.png"))
    err_text = page3.text_content("#form-error")
    bot_classes = page3.evaluate("document.getElementById('bot').getAttribute('class') || ''")
    err_visible = page3.evaluate("!document.getElementById('form-error').hidden")
    print(f"[error] msg={err_text!r} visible={err_visible}")
    print(f"[error] bot={bot_classes}")
    assert err_visible and err_text, "错误提示不可见或为空"
    assert bot_classes.strip(), "吉祥物无状态类"
    assert "encourage" in bot_classes, f"吉祥物未进入鼓励状态: {bot_classes}"
    # 空表单 -> 友好引导文案「请先填上昵称和密码～」
    assert "填上昵称" in err_text, f"错误文案应友好引导: {err_text}"
    print("  console errors:", errs3 if errs3 else "none")

    # 6) 吉祥物输入反馈：聚焦用户名 -> thinking
    page3.click("#username")
    page3.wait_for_timeout(400)
    bot_focus = page3.evaluate("document.getElementById('bot').getAttribute('class') || ''")
    print(f"[focus] bot={bot_focus}")
    assert "thinking" in bot_focus, f"聚焦时吉祥物未进入思考状态: {bot_focus}"

    browser.close()
    print("\n全部检查通过 ✅")
