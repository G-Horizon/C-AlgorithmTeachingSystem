"""串行写队列：飞书同一表不支持并发写（错误码 1254291）。

所有飞书写操作投进单消费者队列，由后台 worker 逐个执行。
调用方非阻塞：enqueue() 只入队，不等待、不抛错——飞书不可用/慢不影响主流程。
"""
from __future__ import annotations

import logging
import queue
import threading

_log = logging.getLogger("feishu.writer")

_q: "queue.Queue[tuple]" = queue.Queue()
_worker: threading.Thread | None = None
_log_path = None  # 失败日志，见 _record_failure


def _record_failure(fn_name: str, exc: Exception) -> None:
    """记录一次同步失败到 backend/agent-runs/<user>/feishu-sync.log（尽力而为）。"""
    global _log_path
    try:
        if _log_path is None:
            from pathlib import Path
            from app.agent import AGENT_RUN_LOG_DIR
            _log_path = Path(AGENT_RUN_LOG_DIR) / "feishu-sync.log"
        with open(_log_path, "a", encoding="utf-8") as fh:
            fh.write(f"{fn_name}: {type(exc).__name__}: {exc}\n")
    except Exception:
        pass


def _run() -> None:
    while True:
        fn, args, kwargs = _q.get()
        try:
            fn(*args, **kwargs)
        except Exception as exc:
            _log.warning("飞书同步失败 %s: %s", getattr(fn, "__name__", "?"), exc)
            _record_failure(getattr(fn, "__name__", "?"), exc)
        finally:
            _q.task_done()


def enqueue(fn, *args, **kwargs) -> None:
    """把一次写操作投进队列。fn 需是线程安全的（bitable.sync_task 等）。"""
    global _worker
    if _worker is None or not _worker.is_alive():
        _worker = threading.Thread(target=_run, name="feishu-writer", daemon=True)
        _worker.start()
    _q.put((fn, args, kwargs))
