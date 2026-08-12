"""截图执行细节区域，检查显示问题。"""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    page.goto("http://localhost:5173/generate", wait_until="load", timeout=30000)
    page.wait_for_timeout(1500)
    page.locator("input[name=lesson][value=insertion-sort]").check(force=True)
    page.locator(".generate-start-button").click()
    page.wait_for_timeout(50000)  # 等执行细节累积

    # 截图整个执行面板 + 执行细节区域
    page.screenshot(path=".playwright-cli/flow-full.png", full_page=True)
    flow = page.locator(".agent-flow")
    if flow.count() > 0:
        flow.screenshot(path=".playwright-cli/flow-area.png")
        # dump 布局信息
        info = page.evaluate("""() => {
          const flow = document.querySelector('.agent-flow');
          if (!flow) return null;
          const cs = getComputedStyle(flow);
          const list = document.querySelector('.agent-flow-list');
          const lcs = list ? getComputedStyle(list) : null;
          const cards = document.querySelectorAll('.agent-tool-card');
          const cardInfo = [];
          for (let i = 0; i < Math.min(cards.length, 5); i++) {
            const c = cards[i];
            const ccs = getComputedStyle(c);
            const head = c.querySelector('.agent-tool-head');
            const hcs = head ? getComputedStyle(head) : null;
            cardInfo.push({
              card: { bg: ccs.backgroundColor, border: ccs.borderColor, h: ccs.height, display: ccs.display, flexDir: ccs.flexDirection },
              head: hcs ? { display: hcs.display, flexDir: hcs.flexDirection, align: hcs.alignItems } : null,
              headHTML: head ? head.innerHTML.slice(0, 200) : null,
            });
          }
          return {
            flow: { bg: cs.backgroundColor, border: cs.borderColor, h: cs.height, radius: cs.borderRadius },
            list: lcs ? { display: lcs.display, gap: lcs.gap, maxH: lcs.maxHeight } : null,
            cards: cardInfo,
          };
        }""")
        import json
        print(json.dumps(info, ensure_ascii=False, indent=1), flush=True)
    else:
        print("无 .agent-flow", flush=True)
    print("console errors:", errors[:3], flush=True)
    ctx.close()
    browser.close()
