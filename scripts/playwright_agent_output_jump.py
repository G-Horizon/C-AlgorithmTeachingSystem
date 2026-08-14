"""/interactive/agent-output 运行时新产物跳转验证（SPA 场景，glob 快照过期）：
真实用户流程：先生成 → 新产物写入磁盘 → 点「进入产物交互页」→ 应该直接显示刚生成的产物。

模拟步骤（复用真实 reducer/渲染代码）：
  1. 先访问一次产物页（chunk 加载，glob 快照建立 = 当时磁盘上的产物）；
  2. SPA 切回 /generate（产物页 chunk 留在缓存里）；
  3. 往磁盘写入一个新产物（模拟刚生成完，不在 glob 快照里）；
  4. SPA 切回产物页 ?file=<新产物> → 应选中并加载该产物（后端实时列表 + 动态 import 兜底）。

依赖：后端 127.0.0.1:8000 在线；Vite dev 5173。
"""

import shutil
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173"
NEW_HEX = "ffffffffffffffff"  # 时间前缀 + 随机，取极大值保证"最新"排最前
NEW_REL = f"local/{NEW_HEX}/fresh-spec.ts"
NEW_ABS = f"frontend/src/agent-output/{NEW_REL}"
SRC_ABS = "frontend/src/agent-output/local/c62d8927267a166a/insertion-sort.ts"


def main():
    failures = []

    def check(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" — " + extra) if extra else ""))
        if not cond:
            failures.append(name)

    # 写新产物：拷贝一份合法 spec，改名导出函数（findCreateSpec 需要 create*Spec）
    import os

    os.makedirs(os.path.dirname(NEW_ABS), exist_ok=True)
    with open(SRC_ABS, encoding="utf-8") as f:
        content = f.read()
    content = content.replace("createInsertionSortSpec", "createFreshTestSpec")
    with open(NEW_ABS, "w", encoding="utf-8") as f:
        f.write(content)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1400, "height": 900})

            # 1) 先访问产物页 → chunk 加载，glob 快照建立（此刻磁盘上没有新产物）
            page.goto(f"{BASE}/interactive/agent-output")
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(1500)
            first = page.locator(".agent-output-item.selected").inner_text()
            check("首次访问有默认选中", len(first) > 0)

            # 2) SPA 切到 /generate（产物页 chunk 留在缓存，glob 不再刷新）
            page.goto(f"{BASE}/generate")
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(800)

            # 3) 此时新产物已写入磁盘（模拟刚生成完）→ SPA 切回产物页，带 ?file= 指向新产物
            page.goto(f"{BASE}/interactive/agent-output?file={NEW_REL}")
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(2500)

            selected = page.locator(".agent-output-item.selected")
            check("选中项 = 新产物", selected.count() == 1 and NEW_REL in selected.inner_text(),
                  f"got={selected.inner_text()[:80] if selected.count() else 'none'}")
            err = page.locator(".generate-error")
            check("无加载错误", err.count() == 0, err.inner_text()[:80] if err.count() else "")
            spec_head = page.locator(".agent-output-spec-head strong")
            check("预览标题出现", spec_head.count() == 1, spec_head.inner_text() if spec_head.count() else "none")

            page.screenshot(path="scripts/frame_checks/agent_output_runtime_jump.png")
            browser.close()
    finally:
        import os

        if os.path.exists(NEW_ABS):
            os.remove(NEW_ABS)
            # 清掉空 hex 目录
            d = os.path.dirname(NEW_ABS)
            try:
                if not os.listdir(d):
                    os.rmdir(d)
            except OSError:
                pass

    print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
    sys.exit(0 if not failures else 1)


if __name__ == "__main__":
    main()
