"""飞书长连接探针：独立进程连同一应用 WS，验证事件投递链路。

用法：cd backend && python scripts/ws_probe.py <min>

- 日志落 logs/ws_probe.log：连接生命周期 + 收到的每个事件
- 默认跑 3 分钟自动退出（Ctrl+C 可提前退）
"""
from __future__ import annotations

import io
import sys
import time
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

log_path = Path(__file__).resolve().parents[1] / "logs" / "ws_probe.log"
log_path.parent.mkdir(exist_ok=True)


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def main() -> None:
    minutes = float(sys.argv[1]) if len(sys.argv) > 1 else 3.0
    from lark_oapi.core.enum import LogLevel
    from lark_oapi.event.dispatcher_handler import EventDispatcherHandler
    from lark_oapi.ws import Client as WsClient

    from app.feishu.client import _env_local_value

    app_id = _env_local_value("FEISHU_APP_ID")
    app_secret = _env_local_value("FEISHU_APP_SECRET")
    if not app_id or not app_secret:
        log("FAIL: 缺 FEISHU_APP_ID/SECRET")
        return

    def on_event(data) -> None:
        event = getattr(data, "event", None) or data
        msg = getattr(event, "message", None)
        if msg is not None:
            log(f"RECV message_id={getattr(msg, 'message_id', '')} "
                f"chat={getattr(msg, 'chat_id', '')} text={getattr(msg, 'content', '')[:120]}")
        else:
            log(f"RECV unknown: {str(data)[:200]}")

    handler = (
        EventDispatcherHandler.builder("", "", LogLevel.ERROR)
        .register_p2_im_message_receive_v1(on_event)
        .build()
    )
    ws = WsClient(app_id=app_id, app_secret=app_secret, event_handler=handler,
                  log_level=LogLevel.DEBUG)
    log(f"START app={app_id} 监听 {int(minutes*60)}s")
    try:
        ws.start()
    except Exception as exc:
        log(f"WS-FAIL {type(exc).__name__}: {exc}")
        return
    log("WS-EXIT（start 返回，通常异常退出）")


if __name__ == "__main__":
    main()
