"""飞书开放平台公共客户端：tenant_access_token 缓存 + httpx 统一封装 + 开关降级。

所有飞书集成（生产任务表/题库/学习记录/卡片推送）都复用本模块。
未配置凭证（FEISHU_APP_ID / FEISHU_APP_SECRET）时 enabled=False，所有调用空转，不影响主流程。
"""
from __future__ import annotations

import os
import threading
import time
from pathlib import Path

import httpx

PROJECT_ROOT = Path(__file__).resolve().parents[3]  # backend/app/feishu/client.py → 项目根
ENV_LOCAL = PROJECT_ROOT / ".env.local"
FEISHU_BASE = "https://open.feishu.cn"

# token 有效期 2h，缓存 75%（~1.5h），剩余 <30min 提前续期
_TOKEN_CACHE_SECONDS = 7200 * 0.75


def _env_local_value(key: str) -> str:
    """读取项目 .env.local 里的配置（优先真实环境变量）。.env.local 被 gitignore，不进入 git。"""
    val = os.getenv(key)
    if val:
        return val
    try:
        for line in ENV_LOCAL.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith(key + "="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    except OSError:
        pass
    return ""


def write_env_local(key: str, value: str) -> None:
    """把 key=value 写回 .env.local（追加或替换已有行）。用于自动建表后持久化 app_token/table_id。"""
    try:
        lines = ENV_LOCAL.read_text(encoding="utf-8").splitlines() if ENV_LOCAL.exists() else []
    except OSError:
        lines = []
    key_line = f"{key}={value}"
    replaced = False
    for i, line in enumerate(lines):
        if line.strip().startswith(key + "="):
            lines[i] = key_line
            replaced = True
            break
    if not replaced:
        lines.append(key_line)
    try:
        ENV_LOCAL.write_text("\n".join(lines) + "\n", encoding="utf-8")
    except OSError:
        pass


class FeishuClient:
    """线程安全的飞书 API 客户端：token 缓存 + 统一请求 + 错误重试。"""

    def __init__(self) -> None:
        self.app_id = _env_local_value("FEISHU_APP_ID")
        self.app_secret = _env_local_value("FEISHU_APP_SECRET")
        self._token: str | None = None
        self._token_expire = 0.0
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return bool(self.app_id and self.app_secret)

    def _tenant_access_token(self) -> str:
        now = time.time()
        with self._lock:
            if self._token and now < self._token_expire:
                return self._token
            resp = httpx.post(
                f"{FEISHU_BASE}/open-apis/auth/v3/tenant_access_token/internal",
                json={"app_id": self.app_id, "app_secret": self.app_secret},
                timeout=15,
            )
            data = resp.json()
            if data.get("code") != 0:
                raise RuntimeError(f"飞书 token 换取失败: code={data.get('code')} msg={data.get('msg')}")
            self._token = data.get("tenant_access_token", "")
            self._token_expire = now + float(data.get("expire", 7200)) * 0.75
            return self._token

    def request(self, method: str, path: str, *, json: dict | None = None, params: dict | None = None,
                timeout: float = 20) -> dict:
        """统一调用飞书 API，返回 JSON dict。

        错误码说明（部分）：
          - 99991661~99991664  token 相关（过期/非法）→ 清 token 重试一次
          - 99991663/99991664  限流（令牌桶）→ 退避重试
          - 99991671/99991672  无权限 / scope 未开通 → 直接抛错（提示去开发者后台申请）
          - 1254291           多维表格同表并发写 → 退避重试（writer 串行后通常不再出现）
        """
        if not self.enabled:
            raise RuntimeError("飞书未配置（FEISHU_APP_ID/FEISHU_APP_SECRET 缺失）")
        last: dict = {"code": -1, "msg": "unknown"}
        for attempt in range(3):
            token = self._tenant_access_token()
            try:
                resp = httpx.request(
                    method, f"{FEISHU_BASE}{path}",
                    headers={"Authorization": f"Bearer {token}"},
                    json=json, params=params, timeout=timeout,
                )
                last = resp.json()
            except Exception as exc:  # 网络异常：退避重试
                last = {"code": -1, "msg": f"network: {exc}"}
                time.sleep(1.0 + attempt)
                continue
            code = last.get("code", -1)
            if code == 0:
                return last
            # token 相关 / 限流：清缓存重试
            if code in (99991661, 99991662, 99991663, 99991664, 99991666):
                with self._lock:
                    self._token = None
                time.sleep(0.5 + attempt)
                continue
            if code == 1254291:  # 同表并发写：退避重试
                time.sleep(1.0 + attempt)
                continue
            if code in (99991671, 99991672):
                raise PermissionError(
                    f"飞书权限不足 code={code} msg={last.get('msg')} —— 请到开发者后台开通对应 scope 并发布版本"
                )
            # 其他业务错误直接返回，由调用方决定是否忽略
            break
        return last


# 模块级单例（app 生命周期共享 token 缓存）
client = FeishuClient()
