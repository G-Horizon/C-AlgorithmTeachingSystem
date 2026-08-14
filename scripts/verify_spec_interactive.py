"""验收检测：单个 agent 产物能否被"真实交互"驱动到 complete。

用法：
    python scripts/verify_spec_interactive.py <agent-output 相对路径> [--base-url http://127.0.0.1:5173] [--json]

逻辑（等价于真实用户操作）：
1. 打开产物交互页 ?file=<path>
2. 若加载失败（渲染错误/校验失败）→ 拒绝
3. 循环：点"开始操作"/命中区/选择按钮/拖拽命中区/下一步，直到 complete 或超时
4. 输出 PASS/FAIL + 卡点信息

这是 Skill verify 步的"动态验收"：静态校验（check_specs）保证结构合法，
本脚本保证"真人真能玩到完成"。两者都过才算验收通过。
"""
import argparse
import json
import sys
from playwright.sync_api import sync_playwright

HIT = ".rich-seq-hit-target, .rich-graph-hit-target, .rich-table-hit-target, .rich-grid-hit-target, .rich-recursion-hit-target, .rich-num-hit-target"
CHOICE = ".rich-seq-choice button, .rich-graph-choice button, .rich-table-choice button, .rich-interval-choice button, .rich-recursion-choice button"

MAX_STEPS = 200


def verify_file(page, file: str, base_url: str) -> dict:
    page.goto(f"{base_url}/interactive/agent-output?file={file}", wait_until="load", timeout=30000)
    page.wait_for_timeout(1800)

    # 加载失败
    err = page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail")
    if err.count():
        return {"file": file, "ok": False, "reason": "load_failed", "detail": err.first.inner_text()[:120]}

    def fp():
        pr = page.locator(".rich-lab-prompt").inner_text() if page.locator(".rich-lab-prompt").count() else ""
        fb = page.locator(".rich-lab-feedback").inner_text() if page.locator(".rich-lab-feedback").count() else ""
        return (pr, fb)

    def is_complete():
        pr, _ = fp()
        return pr.startswith("完成") or "排好" in pr or "排啦" in pr or "全部" in pr

    last_btn = -1
    first_checked = False
    for step in range(MAX_STEPS):
        if is_complete():
            return {"file": file, "ok": True, "steps": step, "reason": "complete"}
        before = fp()
        acted = False

        # 暂停自动演示（若上一步误启动）
        if page.locator("button[aria-label='暂停演示']").count():
            try:
                page.locator("button[aria-label='暂停演示']").first.click(timeout=800)
                acted = True
            except Exception:
                pass
        # 开始操作（ready 步）
        b0 = page.locator("button:has-text('开始操作')").first
        if not acted and b0.count() and b0.is_visible() and b0.is_enabled():
            try:
                b0.click(timeout=800)
                page.wait_for_timeout(600)
                acted = True
            except Exception:
                pass
        # 进入后的第一个交互步必须有可操作控件（命中区/按钮/继续），否则用户会觉得"无法交互"。
        # 在 ready 之后的第一个非 ready 步检查。
        if not first_checked and page.locator("button:has-text('开始操作')").count() == 0:
            first_checked = True
            pr_now, _ = fp()
            has_op = (
                page.locator(HIT).count() > 0
                or page.locator(CHOICE).count() > 0
                or page.locator("button:has-text('继续')").count() > 0
            )
            if not has_op and not is_complete():
                return {"file": file, "ok": False, "reason": "first_step_dead", "detail": f"进入后第一步无任何可操作控件：{pr_now[:40]}"}
        # 命中区点击
        hit = page.locator(HIT)
        if not acted and hit.count() >= 1:
            box = hit.first.bounding_box()
            if box:
                try:
                    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                    acted = True
                except Exception:
                    pass
        # 选择按钮（retry 时旋转）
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
        # 拖拽命中区
        if not acted and hit.count() >= 1:
            box = hit.first.bounding_box()
            if box:
                sx, sy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
                try:
                    page.mouse.move(sx, sy)
                    page.mouse.down()
                    page.wait_for_timeout(50)
                    page.mouse.move(sx + 170, sy, steps=6)
                    page.wait_for_timeout(50)
                    page.mouse.up()
                    acted = True
                except Exception:
                    pass
        # 无操作区时的"继续"按钮（纯展示 compare 步）
        cont = page.locator("button:has-text('继续')").first
        if not acted and cont.count() and cont.is_visible() and cont.is_enabled():
            try:
                cont.click(timeout=800)
                acted = True
            except Exception:
                pass
        # 下一步
        nb = page.locator("button[aria-label='下一步']")
        if not acted and nb.count() and nb.is_enabled():
            try:
                nb.click(timeout=800)
                acted = True
            except Exception:
                pass
        if not acted:
            return {"file": file, "ok": False, "reason": "no_action", "detail": before[0][:60]}

        page.wait_for_timeout(650)
        after = fp()
        if after == before and page.locator(".rich-feedback-retry").count() == 0:
            # 命中区点击可能无效果，补一次左拖
            hit = page.locator(HIT)
            if hit.count() >= 1:
                box = hit.first.bounding_box()
                if box:
                    sx, sy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
                    page.mouse.move(sx, sy)
                    page.mouse.down()
                    page.wait_for_timeout(50)
                    page.mouse.move(sx - 170, sy, steps=6)
                    page.wait_for_timeout(50)
                    page.mouse.up()
                    page.wait_for_timeout(650)

    return {"file": file, "ok": False, "reason": "timeout", "detail": "超过最大步数未到达完成"}


def main():
    parser = argparse.ArgumentParser(description="验收单个 spec 产物能否交互到完成")
    parser.add_argument("file", help="agent-output 相对路径，如 local/<hex>/insertion-sort.ts")
    parser.add_argument("--base-url", default="http://127.0.0.1:5173")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1500, "height": 1000})
        page = ctx.new_page()
        result = verify_file(page, args.file, args.base_url)
        ctx.close()
        browser.close()

    if args.json:
        print(json.dumps(result, ensure_ascii=False))
    else:
        mark = "PASS" if result["ok"] else "FAIL"
        print(f"[{mark}] {result['file']}  reason={result['reason']}  detail={result.get('detail', '')[:80]}")
    sys.exit(0 if result["ok"] else 1)


if __name__ == "__main__":
    main()
