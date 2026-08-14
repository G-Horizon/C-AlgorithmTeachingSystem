"""/generate 页 UI 验证：elicit 需求输入 + solve 导入对话框（不触发真实生成）。"""

import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173/generate"
SAMPLE_MD = (
    "## 题目描述\n给定 n 个整数，按从小到大排序，输出冒泡排序中的交换次数。\n\n"
    "## 输入格式\n第一行 n，第二行 n 个整数。\n\n"
    "## 输出格式\n第一行排序后数组，第二行交换次数。\n\n"
    "## 样例输入\n```\n5\n5 1 4 2 8\n```\n\n"
    "## 样例输出\n```\n1 2 4 5 8\n4\n```"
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
        page.wait_for_timeout(800)

        # ---------- 三板块结构（Cherry Studio 布局） ----------
        side = page.locator("aside.generate-side")
        right = page.locator("div.generate-right")
        run_pane = page.locator("div.generate-run")
        composer = page.locator("div.generate-composer")
        check("左板块存在", side.count() == 1)
        check("右列存在", right.count() == 1)
        check("右列含运行板", run_pane.count() == 1)
        check("右列含 composer", composer.count() == 1)
        # 右列内：运行板在上、composer 在下
        run_box = run_pane.bounding_box()
        comp_box = composer.bounding_box()
        check("运行板在 composer 上方", run_box["y"] < comp_box["y"])
        check("composer 在右列内部", comp_box["x"] >= right.bounding_box()["x"])

        # ---------- 侧栏两段式（Cherry Studio：助手选择 + 历史话题） ----------
        seg_btns = page.locator(".generate-assistant-seg-btn")
        check("助手选择分段存在", seg_btns.count() == 2)
        check("分段含两个模式", "教研提需" in seg_btns.all_inner_texts()[0] and "习题求解" in seg_btns.all_inner_texts()[1])
        check("历史话题区存在", page.locator(".generate-topic-head strong").count() == 1)
        check("新建话题按钮存在", page.locator("button.generate-topic-new").count() == 1)
        check("话题列表容器存在", page.locator(".generate-topic-list").count() == 1)

        # ---------- elicit 默认模式 ----------
        # 需求输入框已与右侧 composer 合并：同一个输入框，输入阶段填需求
        composer_input = composer.locator("textarea.generate-composer-input")
        check("composer 输入框存在", composer_input.count() == 1)
        check("侧栏不再有需求 textarea", page.locator("textarea.requirement-textarea").count() == 0)
        check("elicit 输入阶段起点面在运行区", page.locator(".generate-input-pane.elicit").count() == 1)
        # 开始追问按钮在底部 composer；需求为空时禁用
        start_btn = page.locator("button.generate-composer-primary")
        check("开始追问按钮在 composer", start_btn.count() == 1 and "开始追问" in start_btn.inner_text())
        check("侧栏不再有开始按钮", page.locator("button.generate-start-button").count() == 0)
        check("需求为空时开始追问禁用", start_btn.is_disabled())

        # 模板 chip 预填（现在也在 composer 里）
        chips = page.locator(".generate-composer-templates button.requirement-template-chip")
        check("4 个模板 chip 在 composer", chips.count() == 4)
        chips.nth(0).click()
        val = composer_input.input_value()
        check("点击模板预填 composer 输入框", "## 目标课时" in val and "冒泡排序" in val)
        # 填好后按钮可用
        start_btn = page.locator("button.generate-composer-primary")
        check("填需求后开始追问可用", start_btn.is_enabled())

        # ---------- solve 模式 ----------
        page.locator(".generate-assistant-seg-btn", has_text="习题求解").click()
        page.wait_for_timeout(400)
        check("solve 例题列表在运行区起点面", page.locator(".generate-input-pane.solve .generate-lesson-card").count() >= 5)
        check("solve 起点面在运行区", page.locator(".generate-input-pane.solve").count() == 1)
        import_btn = page.locator("button.generate-import-open")
        check("导入按钮存在", import_btn.count() == 1)
        # 侧栏不应再有旧的大 textarea
        check("旧导入 textarea 已移除", page.locator("textarea.generate-import-textarea").count() == 0)

        # 打开对话框
        import_btn.click()
        page.wait_for_timeout(300)
        dialog = page.locator("div.import-dialog")
        check("对话框打开", dialog.count() == 1)
        check("对话框头部标题", "导入 Markdown 题目" in dialog.locator(".import-dialog-header").inner_text())
        check("双栏布局", dialog.locator(".import-dialog-editor").count() == 1 and dialog.locator(".import-dialog-preview").count() == 1)

        # 粘贴题目 -> 预览实时渲染
        dialog.locator("textarea.import-dialog-textarea").fill(SAMPLE_MD)
        page.wait_for_timeout(300)
        preview = dialog.locator(".import-preview-content")
        check("预览渲染题目描述", "交换次数" in preview.inner_text())
        check("预览渲染样例", preview.locator(".import-preview-sample").count() >= 1)
        check("确认按钮可用", dialog.locator("button.import-dialog-confirm").is_enabled())

        # 确认 -> 已导入卡片
        dialog.locator("button.import-dialog-confirm").click()
        page.wait_for_timeout(400)
        check("对话框关闭", page.locator("div.import-dialog").count() == 0)
        imported = page.locator(".generate-imported-card")
        check("已导入卡片出现", imported.count() == 1)
        check("已导入标题正确", "冒泡排序" in imported.inner_text() or "题目描述" in imported.inner_text())

        # 移除 -> 回到例题
        page.locator("button.generate-imported-remove").click()
        page.wait_for_timeout(300)
        check("移除后卡片消失", page.locator(".generate-imported-card").count() == 0)

        # 无内容确认按钮禁用
        import_btn.click()
        page.wait_for_timeout(200)
        d2 = page.locator("div.import-dialog")
        check("空对话框确认禁用", d2.locator("button.import-dialog-confirm").is_disabled())
        # Esc 关闭
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check("Esc 关闭对话框", page.locator("div.import-dialog").count() == 0)

        # 窄视口：无横向滚动
        page.set_viewport_size({"width": 420, "height": 800})
        page.wait_for_timeout(300)
        hscroll = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("窄视口无横向滚动", hscroll <= 0, f"scrollWidth diff={hscroll}")

        browser.close()

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
