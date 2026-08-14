"""/generate 思路追问 Markdown 渲染验证：
1. 填一段富含 Markdown（标题/粗体/列表/行内代码/公式/引用）的需求 → 开始追问；
2. 需求描述卡（走同一 MarkdownText 组件）应渲染出对应 DOM；
3. 若 Agent 首问气泡出现，也断言它是 Markdown 渲染而非纯文本。
"""

import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
RICH_MD = (
    "## 目标课时\n"
    "用冒泡排序教**交换相邻元素**，需要 $O(n^2)$ 复杂度讲解。\n"
    "\n"
    "### 要做的互动\n"
    "1. 点选要比较的两个数\n"
    "2. 拖拽交换\n"
    "3. 代码行 `swap(a[i], a[i+1])`\n"
    "\n"
    "> 提示：先问孩子能不能看出最大数会\"浮\"到末尾。"
)


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.goto(BASE)
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)

        composer_input = page.locator("textarea.generate-composer-input")
        composer_input.fill(RICH_MD)
        page.locator("button.generate-composer-primary").click()
        page.wait_for_timeout(400)

        # ---- 需求描述卡：同一个 MarkdownText，受控输入，断言渲染结构 ----
        card = page.locator(".requirement-card-body .markdown-text")
        try:
            card.wait_for(state="visible", timeout=15000)
        except Exception:
            check("需求描述卡出现", False)
            browser.close()
            print(f"\n{len(failures)} FAILURES: {failures}")
            sys.exit(1)

        html = card.evaluate("(el) => el.innerHTML")
        check("h2 渲染为标题", "<h2" in html)
        check("h3 渲染为标题", "<h3" in html)
        check("粗体渲染", "<strong" in html and "交换相邻元素" in html)
        check("有序列表渲染", "<ol" in html and "<li" in html)
        check("行内代码渲染", '<code class="md-inline-code"' in html and "swap(a[i]" in html)
        check("公式渲染 KaTeX", "katex" in html and "O(n" in html)
        check("引用渲染", "<blockquote" in html)
        check("原文不泄露语法", "**交换相邻元素**" not in html and "$O(n^2)$" not in html)
        page.screenshot(path="scripts/frame_checks/brainstorm_md_requirement_card.png")

        # ---- Agent 首问气泡：断言 Markdown 渲染而非纯文本 ----
        bubble = page.locator(".brainstorm-msg.agent .bubble .markdown-text")
        try:
            bubble.first.wait_for(state="visible", timeout=90000)
            bubble_html = bubble.first.evaluate("(el) => el.innerHTML")
            print("agent bubble html (前 300 字):", bubble_html[:300].replace("\n", " "))
            # 至少渲染出块级或行内结构（非 <p> 直出原文即视为 markdown 生效）
            check("首问气泡为 Markdown 渲染",
                  ("<p" in bubble_html and "〔question〕" not in bubble_html) or "<li" in bubble_html,
                  f"len={len(bubble_html)}")
            page.screenshot(path="scripts/frame_checks/brainstorm_md_question_bubble.png")
        except Exception:
            # Agent 会话可能慢/未配模型：需求卡已验证 Markdown，气泡超时不判失败
            print("WARN agent 首问气泡未在 90s 内出现（需求卡 Markdown 已验证）")

        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
