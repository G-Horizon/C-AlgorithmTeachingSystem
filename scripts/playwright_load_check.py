"""逐个加载全部插入排序产物，检查加载是否失败（渲染错误/校验失败/空）。"""
import glob, sys
from playwright.sync_api import sync_playwright

files = [f.replace("frontend/src/", "").replace("\\", "/") for f in glob.glob("frontend/src/agent-output/**/*.ts", recursive=True)]
ins = [f for f in files if "insertion" in f]
print("插入排序产物数:", len(ins))

failures = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    page = ctx.new_page()
    for f in ins:
        page.goto(f"http://127.0.0.1:5173/interactive/agent-output?file={f}", wait_until="load", timeout=20000)
        page.wait_for_timeout(1200)
        err = page.locator(".spec-lab-render-error, .generate-error, .agent-output-fail")
        n = page.locator(".agent-output-spec-head strong").inner_text() if page.locator(".agent-output-spec-head").count() else ""
        mark = "LOAD_FAIL" if err.count() else ("ok" if n else "EMPTY")
        print(f"{mark:10} {f}  {n[:24]}")
        if err.count():
            msg = err.first.inner_text()[:80]
            print("         ", msg)
            failures.append(f + " :: " + msg)
    ctx.close(); b.close()

print()
if failures:
    print("FAILED:")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("ALL LOAD OK")
