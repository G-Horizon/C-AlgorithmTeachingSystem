"""确认 /generate 深色主题仍正常（不破坏深色）。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 950}, color_scheme="dark")
    page = ctx.new_page()
    page.goto("http://localhost:5173/generate", wait_until="load", timeout=30000)
    page.wait_for_timeout(1200)
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    page.wait_for_timeout(400)
    info = page.evaluate("""() => {
      const pick = (sel) => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); return cs.backgroundColor; };
      return { agent: pick('.generate-agent'), stepCard: pick('.generate-step-card'), side: pick('.generate-side') };
    }""")
    print("dark generate:", info)
    ok = info["agent"] == "rgb(15, 23, 42)" and info["stepCard"] == "rgb(11, 18, 32)"
    print("RESULT:", "PASS" if ok else "FAIL")
    ctx.close()
    browser.close()
