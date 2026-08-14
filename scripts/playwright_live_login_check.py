"""线上回归：site.zhjnotfound.top 新登录页 浅色/暗色/移动端/错误反馈/真实登录流。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")
from playwright.sync_api import sync_playwright

URL = "https://site.zhjnotfound.top/login"
ADMIN, PWD = "admin", "Aa0@Aa0@"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    def new_page(width, height):
        ctx = browser.new_context(viewport={"width": width, "height": height})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        return page, errors

    def layout(page, label):
        d = page.evaluate("""() => {
          const r = {scrollW: document.documentElement.scrollWidth, viewW: innerWidth,
            hasHScroll: document.documentElement.scrollWidth > innerWidth + 1};
          const q = (s) => { const el = document.querySelector(s); if (!el) return null;
            const b = el.getBoundingClientRect();
            return {w: Math.round(b.width), h: Math.round(b.height), vis: !!(el.offsetWidth||el.offsetHeight||el.getClientRects().length)};
          };
          r.card = q('.login-card'); r.bot = q('.bot'); r.btn = q('.submit-btn');
          r.toggle = q('.theme-toggle'); r.theme = document.documentElement.dataset.theme;
          return r;
        }""")
        assert not d["hasHScroll"], f"{label}: 水平溢出"
        assert d["card"] and d["card"]["vis"] and d["bot"] and d["bot"]["vis"], f"{label}: 卡片/吉祥物不可见"
        assert d["btn"]["w"] >= 280, f"{label}: 按钮过窄"
        print(f"[{label}] theme={d['theme']} card={d['card']['w']}x{d['card']['h']} btn={d['btn']['w']}x{d['btn']['h']} scrollOK")
        return d

    # 1) 浅色桌面
    p1, e1 = new_page(1440, 950)
    p1.goto(URL, wait_until="load", timeout=40000)
    p1.wait_for_timeout(1800)
    assert "学习工作台" in p1.title(), f"标题错误: {p1.title()}"
    layout(p1, "light-desktop")
    assert not e1, f"console errors: {e1}"

    # 2) 暗色桌面（SPA 主题设置）
    p1.evaluate("localStorage.setItem('algorithm-learning:settings:v1', JSON.stringify({theme:'dark'}))")
    p1.reload(wait_until="load")
    p1.wait_for_timeout(1500)
    d2 = layout(p1, "dark-desktop")
    assert d2["theme"] == "dark", "暗色未生效"

    # 3) 主题切换按钮（切回浅色）
    p1.click("#theme-toggle")
    p1.wait_for_timeout(400)
    assert p1.evaluate("document.documentElement.dataset.theme") == "light", "主题切换失败"

    # 4) 移动端
    p2, e2 = new_page(390, 844)
    p2.goto(URL, wait_until="load", timeout=40000)
    p2.wait_for_timeout(1600)
    m = layout(p2, "mobile")
    assert m["card"]["w"] <= 390, f"移动端卡片超宽 {m['card']}"
    assert not e2, f"mobile console errors: {e2}"

    # 5) 空表单 -> 友好错误 + 吉祥物鼓励
    p2.click("#submit-btn")
    p2.wait_for_timeout(500)
    err = p2.text_content("#form-error")
    bot = p2.evaluate("document.getElementById('bot').getAttribute('class') || ''")
    assert err and "填上昵称" in err, f"空表单错误文案异常: {err!r}"
    assert "encourage" in bot, f"吉祥物未鼓励: {bot}"
    print(f"[empty-form] msg={err!r} bot={bot}")

    # 6) 错误密码 -> 401 友好提示
    p2.fill("#username", ADMIN)
    p2.fill("#password", "wrong-pass-xyz")
    p2.click("#submit-btn")
    p2.wait_for_timeout(1500)
    err = p2.text_content("#form-error")
    bot = p2.evaluate("document.getElementById('bot').getAttribute('class') || ''")
    assert err and "不对" in err, f"401 文案异常: {err!r}"
    assert "encourage" in bot, f"401 时吉祥物未鼓励: {bot}"
    print(f"[wrong-pwd] msg={err!r} bot={bot}")

    # 7) 正确密码 -> 进入工作台
    p2.fill("#password", PWD)
    p2.click("#submit-btn")
    p2.wait_for_timeout(5000)
    final = p2.url
    assert "/login" not in final, f"登录成功应离开 /login: {final}"
    print(f"[login-success] final={final}")

    # 8) 工作台是否正常渲染
    p2.wait_for_selector(".app-shell", timeout=15000)
    sidebar = p2.evaluate("!!document.querySelector('.sidebar')")
    print(f"[workspace] sidebar={sidebar}")
    assert sidebar, "工作台侧栏未渲染"

    browser.close()
    print("\n线上回归全部通过 ✅")
