"""自测：四种卡片直发测试群，验证卡片 JSON 2.0 格式（schema + body.elements）。

用法：cd backend && python scripts/test_send_cards.py
依赖 .env.local 的 FEISHU_APP_ID/SECRET/CHAT_ID。
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # backend/

from app.feishu import im
from app.feishu import events
from app.feishu.client import _env_local_value

chat_id = _env_local_value("FEISHU_CHAT_ID")
assert chat_id, "FEISHU_CHAT_ID 未配置"
print(f"目标群: {chat_id}")

cards = [
    ("开始生成", events._start_card("生成一个堆排序教学视频", "video", "TEST0001")),
    ("进度", im.progress_card("TEST0001", "video", "render", "堆排序视频")),
    ("生成完成", im.agent_done_card("TEST0001", "video", "堆排序的过程动画",
                                    "https://site.zhjnotfound.top/interactive/agent-output?hex=TEST0001")),
    ("判题Accepted", im.accepted_card("冒泡排序的时间复杂度", 42)),
]

failed = False
for name, card in cards:
    resp = im.send_card("chat_id", chat_id, card)
    ok = resp.get("ok") is True
    status = "OK" if ok else "FAIL"
    print(f"[{status}] {name}: {resp}")
    if not ok:
        failed = True

sys.exit(1 if failed else 0)
