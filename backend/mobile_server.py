"""手机端教学系统服务器入口（Termux 部署用）。

复用 app.main 的全部 API（题库/判题/统计），额外：
1. 登录中间件：所有页面与 API 都需要先登录（复用 E:/AndroidServer 的 users.db）。
2. 托管前端构建产物 dist/（登录后访问）。
3. 判题编译器自适应 clang/g++（手机 Termux）。
4. Agent 网关：手机端无 opencode，禁用（返回不可用提示）。

启动：cd ~/site && python mobile_server.py
"""
import os
import sqlite3
from pathlib import Path

from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import RedirectResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware
from werkzeug.security import check_password_hash

from app.main import app as teaching_app

# ---------- 路径 ----------
BASE = Path(__file__).resolve().parent          # ~/site
DIST = BASE / "dist"                            # 前端构建产物
DB = BASE / "users.db"                          # 登录用户库（复用 Flask 的）

# 判题编译器：手机 Termux 用 clang++，本机可用 g++
if not os.getenv("JUDGE_COMPILER"):
    os.environ["JUDGE_COMPILER"] = "clang++" if os.path.exists("/data/data/com.termux") else "g++"

# ---------- 会话管理 ----------
# 注意：Starlette add_middleware 后添加的在外层。要让 LoginMiddleware 能读 session，
# SessionMiddleware 必须在它外层（先被调用），所以先 add Login，再 add Session。
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
import sys


def find_user(username=None, user_id=None):
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    try:
        if username is not None:
            row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        else:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


PUBLIC_PATHS = {"/login", "/static/login.css", "/favicon.ico"}
STATIC_PREFIXES = ("/static/", "/videos/", "/images/", "/Tex/", "/texts/", "/previews/", "/assets/")


def _is_public(path: str) -> bool:
    if path in PUBLIC_PATHS:
        return True
    # 静态资源：SPA 入口 /index.html 需要登录，但资源文件本身登录后才由前端加载；
    # 为避免未登录时 401 刷屏，允许公开加载静态资源（内容靠页面路由保护）。
    if path.startswith(STATIC_PREFIXES):
        return True
    if path in ("/", ""):
        return False
    return False


class LoginMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path

        # 登录页：POST 校验，GET 返回页面
        if path == "/login":
            if request.method == "POST":
                form = await request.form()
                u = find_user(username=form.get("username", ""))
                if u and check_password_hash(u["password_hash"], form.get("password", "")):
                    request.session["user_id"] = u["id"]
                    request.session["username"] = u["username"]
                    return RedirectResponse("/", status_code=303)
                return JSONResponse({"error": "用户名或密码错误"}, status_code=401)
            # GET 登录页
            login_html = (BASE / "templates" / "login.html")
            if login_html.exists():
                from fastapi.responses import HTMLResponse
                return HTMLResponse(login_html.read_text(encoding="utf-8"))
            return JSONResponse({"error": "请登录"}, status_code=401)

        if path == "/logout":
            request.session.clear()
            return RedirectResponse("/login", status_code=303)

        # 已登录放行
        if request.session.get("user_id"):
            return await call_next(request)

        # 未登录：公开路径放行，其余跳登录
        if _is_public(path):
            return await call_next(request)
        return RedirectResponse("/login", status_code=302)


teaching_app.add_middleware(LoginMiddleware)
teaching_app.add_middleware(SessionMiddleware, secret_key=os.environ.get("APP_SECRET_KEY", "termux-mobile-secret-key"))

# ---------- 登录页静态资源（/login 页面引用的样式） ----------
@teaching_app.get("/static/login.css", include_in_schema=False)
async def login_css():
    from fastapi.responses import FileResponse
    css_path = BASE / "static" / "login.css"
    if css_path.exists():
        return FileResponse(css_path, media_type="text/css")
    raise HTTPException(status_code=404, detail="login.css not found")

# ---------- 静态托管（SPA） ----------
if DIST.is_dir():
    # /assets 等由 StaticFiles 服务；SPA 路由回退到 index.html
    teaching_app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")
    teaching_app.mount("/images", StaticFiles(directory=DIST / "images"), name="images")
    if (DIST / "Tex").is_dir():
        teaching_app.mount("/Tex", StaticFiles(directory=DIST / "Tex"), name="tex")
    if (DIST / "texts").is_dir():
        teaching_app.mount("/texts", StaticFiles(directory=DIST / "texts"), name="texts")
    if (DIST / "previews").is_dir():
        teaching_app.mount("/previews", StaticFiles(directory=DIST / "previews"), name="previews")
    if (DIST / "videos").is_dir():
        teaching_app.mount("/videos", StaticFiles(directory=DIST / "videos"), name="videos")

    @teaching_app.get("/", include_in_schema=False)
    async def index():
        from fastapi.responses import HTMLResponse
        html = (DIST / "index.html").read_text(encoding="utf-8")
        return HTMLResponse(html)

    @teaching_app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        """SPA 前端路由回退：非 API 的 GET 路径都返回 index.html，让 React Router 接管。"""
        from fastapi.responses import HTMLResponse
        # 已有 API / 静态路由会先匹配，这里只兜住前端路由（如 /chapters/...、/problems/...）
        html = (DIST / "index.html").read_text(encoding="utf-8")
        return HTMLResponse(html)


# 覆盖 /api/agent 相关：手机端无 opencode，返回不可用
@teaching_app.get("/api/agent/status", include_in_schema=False)
async def agent_status_disabled():
    return {"ready": False, "reason": "手机端未部署 opencode"}


@teaching_app.post("/api/agent/session", include_in_schema=False)
async def agent_session_disabled():
    raise HTTPException(status_code=501, detail="手机端未部署 opencode Agent 网关")


if __name__ == "__main__":
    import uvicorn
    # 复用现有 Cloudflare 隧道的 8080，无需改面板路由
    port = int(os.environ.get("PORT", "8080"))
    uvicorn.run(teaching_app, host="127.0.0.1", port=port)
