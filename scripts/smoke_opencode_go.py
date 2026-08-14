"""opencode go 真实连通冒烟：先订阅事件流 → POST 会话 → 确认模型回复。

opencode go 是 OpenAI 兼容端点（/v1/chat/completions），配置在 opencode.json 的
provider.opencodego + .env.local 默认。注意时序：极短 prompt 模型秒回，必须先建立
/event 订阅再触发会话，否则事件在订阅前已流过。

用法：python scripts/smoke_opencode_go.py
"""

import json
import sys

import httpx

BASE = "http://127.0.0.1:8000"
PROMPT = "这是一次连通性测试会话，请只回复两个字：明白"


def main():
    got: list[str] = []
    with httpx.stream("GET", f"{BASE}/api/agent/events", timeout=40) as r:
        print("events connected", r.status_code)
        resp = httpx.post(
            f"{BASE}/api/agent/session",
            json={"prompt": PROMPT},
            timeout=15,
        )
        print("session", resp.status_code, resp.json())
        if not resp.json().get("session_id"):
            print("RESULT: FAIL 会话建立失败")
            sys.exit(1)
        for line in r.iter_lines():
            if not line.startswith("data: "):
                continue
            try:
                evt = json.loads(line[6:])
            except Exception:
                continue
            part = (evt.get("properties", {}) or {}).get("part") or {}
            if evt.get("type") == "message.part.updated" and part.get("type") == "text":
                text = (part.get("text") or "").strip()
                if text:
                    got.append(text)
                    print("[text]", text[:60])
            if evt.get("type") == "session.idle":
                print("[idle]")
                break

    ok = any(t != PROMPT for t in got)  # 有非回显的模型输出即视为连通
    print("RESULT:", "PASS opencode go 连通" if ok else "FAIL 未收到模型回复", got[-2:])
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
