"""本机 8080 聚合服务：前端 dist + 后端 API + Agent 网关（固定域名 site.zhjnotfound.top 用）。

架构：site.zhjnotfound.top → Cloudflare Remote Tunnel → 本机 localhost:8080
与手机版 mobile_server.py 的区别：
1. 保留 Agent 网关（/api/agent/* 正常可用，本机有 opencode + 模型凭证）
2. 不加登录中间件（演示友好，与本地 dev 行为一致）
3. 媒体（/videos、/previews）从 media/ 源目录直接挂载，不依赖 build 复制

启动：cd backend && python serve_site.py（监听 127.0.0.1:8080）
"""
import os
from pathlib import Path

import uvicorn
from fastapi import HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from app.main import app as teaching_app

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DIST = PROJECT_ROOT / "frontend" / "dist"
MEDIA = PROJECT_ROOT / "media"

# ---------- 媒体静态托管（源目录直读，避免 dist 复制 1.3G 视频） ----------
# 前端引用 /videos/*.mp4、/previews/*.png、/texts/*、/images/*、/Tex/*（media/ 是 vite publicDir，路径不带 /media 前缀）
MEDIA_SUBDIRS = ("videos", "previews", "texts", "images", "Tex")
for sub in MEDIA_SUBDIRS:
    src = MEDIA / sub
    if src.is_dir():
        teaching_app.mount(f"/{sub}", StaticFiles(directory=src), name=f"media-{sub}")

# ---------- 前端构建产物静态托管 + SPA 回退 ----------
if DIST.is_dir():
    teaching_app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @teaching_app.get("/", include_in_schema=False)
    async def index():
        html = (DIST / "index.html").read_text(encoding="utf-8")
        return HTMLResponse(html)

    @teaching_app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        """SPA 前端路由回退：非 API/静态的 GET 都返回 index.html，让 React Router 接管。"""
        html = (DIST / "index.html").read_text(encoding="utf-8")
        return HTMLResponse(html)
else:
    @teaching_app.get("/", include_in_schema=False)
    async def index_missing():
        raise HTTPException(status_code=500, detail="frontend/dist 不存在，请先 npm run build")


if __name__ == "__main__":
    # 复用固定域名隧道的 8080 路由（面板指向 localhost:8080）
    port = int(os.environ.get("PORT", "8080"))
    uvicorn.run(teaching_app, host="127.0.0.1", port=port)
