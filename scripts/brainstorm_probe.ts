/**
 * Brainstorm 追问协议探测：用真实的 buildBrainstormInitPrompt 建会话，
 * 观察 Agent 是否「一次只问一个问题、用〔question〕包裹、问完就停」，
 * 且不会越界进入 design-doc/produce（即不自己跑完整个生成）。
 *
 * 用法：npx tsx scripts/brainstorm_probe.ts
 */

import { buildBrainstormInitPrompt } from "../frontend/src/agentPrompt";

const BASE = "http://127.0.0.1:8000";

function genHex(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function main() {
  const hex = genHex();
  const outputDir = `frontend/src/agent-output/local/${hex}`;
  const prompt = buildBrainstormInitPrompt(
    "想给孩子们做一个理解快速排序的互动实验，让他们体会分治思想。",
    outputDir,
  );

  // 建会话
  const sessionRes = await fetch(`${BASE}/api/agent/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, hex_id: hex }),
  });
  const sessionData = await sessionRes.json() as { session_id: string };
  console.log("session:", sessionData.session_id);

  // 订阅 SSE，收集 assistant 文本，检测标记
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 100_000);
  let text = "";
  let sawQuestionMark = false;
  let sawStageMark = false;
  let idle = false;
  let errorMsg = "";

  const res = await fetch(`${BASE}/api/agent/events`, { signal: controller.signal });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const line = frame.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        let evt: any;
        try { evt = JSON.parse(line.slice(6)); } catch { continue; }
        const type = evt?.type ?? "";
        const props = evt?.properties ?? {};
        const sid = props.sessionID ?? props.session_id;
        if (sid && sid !== sessionData.session_id) continue;
        if (type === "message.part.updated" || type === "message.part.delta") {
          const ptype = props.part?.type ?? props.field === "text" ? "text" : "";
          if (ptype === "text") {
            const t = typeof props.part?.text === "string" ? props.part.text : (props.delta ?? "");
            text = type === "message.part.delta" ? text + t : t;
            if (/〔question〕/.test(text)) sawQuestionMark = true;
            if (/〔(design-doc|spec-match|produce|verify|elicit)〔|〔(design-doc|spec-match|produce|verify)〕/.test(text)) sawStageMark = true;
          }
        } else if (type === "session.idle") {
          idle = true;
          break;
        } else if (type === "session.error") {
          errorMsg = JSON.stringify(props.error ?? "");
          break;
        }
      }
      if (idle || errorMsg) break;
    }
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }

  console.log("\n===== 探测结果 =====");
  console.log("session.idle:", idle);
  console.log("saw 〔question〕 marker:", sawQuestionMark);
  console.log("saw 越界阶段标记(design-doc/produce/verify):", sawStageMark);
  console.log("error:", errorMsg || "无");
  console.log("\n--- Agent 输出文本 ---\n" + text.slice(0, 1500));

  const ok = idle && sawQuestionMark && !sawStageMark && !errorMsg;
  console.log("\n" + (ok ? "PROBE PASS：Agent 问了一个问题并停下，未越界进入生成。" : "PROBE FAIL"));
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("probe error:", err);
  process.exit(1);
});
