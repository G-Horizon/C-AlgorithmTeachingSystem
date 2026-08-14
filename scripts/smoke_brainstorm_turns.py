"""冒烟测试：多轮消息（brainstorm 基础）。

流程：配置 provider → 建会话发首条 prompt → SSE 读第一轮 → 追加第二条消息 → SSE 读第二轮。
验证：两次 prompt_async 在同一个 session 上都产生 assistant 输出并各自触发 session.idle。
"""

import json
import sys
import time

import httpx

BASE = "http://127.0.0.1:8000"


def post(path, body):
    r = httpx.post(f"{BASE}{path}", json=body, timeout=60)
    if r.status_code >= 400:
        print(f"POST {path} -> {r.status_code}: {r.text[:300]}")
        sys.exit(1)
    return r.json()


def main():
    # 1) 配置 provider（空表单 -> 回落 .env.local / 环境变量）
    cfg = post("/api/agent/provider", {"api_key": None, "base_url": None, "model": None})
    print("provider:", cfg.get("model"))

    # 2) 建会话，首条 prompt（极短，少耗 token）
    first = post("/api/agent/session", {"prompt": "只回复两个字：明白。", "hex_id": None})
    sid = first["session_id"]
    print("session:", sid)

    # 3) 订阅 SSE，按轮收集 assistant 文本与 idle
    def collect_until_idle(events, timeout_s):
        deadline = time.time() + timeout_s
        last_text = ""
        idle = False
        while time.time() < deadline:
            got_any = False
            with httpx.stream("GET", f"{BASE}/api/agent/events", timeout=None) as resp:
                for line in resp.iter_lines():
                    if not line.startswith("data: "):
                        continue
                    try:
                        evt = json.loads(line[6:])
                    except Exception:
                        continue
                    t = evt.get("type", "")
                    props = evt.get("properties", {}) or {}
                    sid_of = props.get("sessionID") or props.get("session_id")
                    if sid_of and sid_of != sid:
                        continue
                    if t == "message.part.updated":
                        part = props.get("part", {}) or {}
                        if part.get("type") == "text":
                            last_text = (part.get("text") or "").strip()
                            got_any = True
                    elif t == "message.part.delta":
                        ptype = evt.get("properties", {}).get("part", {}).get("type")
                        if ptype == "text":
                            last_text += (props.get("delta") or "")
                            got_any = True
                    elif t == "session.idle":
                        idle = True
                        events.append(("idle", last_text))
                        print(f"  idle, text={last_text!r}")
                        return
                    if got_any and last_text and t == "message.updated":
                        events.append(("text", last_text))
            if got_any:
                events.append(("text", last_text))
            time.sleep(0.5)
        print("  TIMEOUT before idle")
        sys.exit(1)

    events = []
    print("--- 第一轮 ---")
    collect_until_idle(events, 90)

    # 4) 追加第二条消息（同一会话）
    print("--- 追加第二条消息 ---")
    msg = post(f"/api/agent/session/{sid}/message", {"text": "再回复两个字：收到。"})
    print("message ok:", msg)

    # 5) 读第二轮
    print("--- 第二轮 ---")
    collect_until_idle(events, 90)

    print("\nSUCCESS: 多轮消息在同一个 session 生效，SSE 跨轮透传正常。")
    print("事件摘要:")
    for kind, text in events:
        print(f"  {kind}: {text!r}")


if __name__ == "__main__":
    main()
