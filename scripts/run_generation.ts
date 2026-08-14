/**
 * 模拟用户：调用真实 Agent 生成一次"插入排序"互动 spec（elicit 模式），
 * 与前端 /generate 完全一致：构建 prompt → POST /api/agent/session → 轮询产物。
 * 产物写入 frontend/src/agent-output/local/<hex>/。
 */
import { buildAgentPrompt } from "../frontend/src/agentPrompt";

const API = "http://127.0.0.1:8000";
const hexId = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
const outputDir = `frontend/src/agent-output/local/${hexId}`;

async function main() {
  const prompt = buildAgentPrompt({
    mode: "elicit",
    lessonTitle: "选择排序",
    description: "每轮选出最小的数放到最前面，体会选择排序",
    outputDir,
  });

  console.log("hex:", hexId);
  console.log("outputDir:", outputDir);

  const sessionRes = await fetch(`${API}/api/agent/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, hex_id: hexId }),
  });
  const sessionData = await sessionRes.json();
  if (!sessionRes.ok) {
    console.error("session 失败:", sessionData);
    process.exit(1);
  }
  console.log("session_id:", sessionData.session_id);

  // 轮询 outputs 直到新文件出现（最多 8 分钟）
  const deadline = Date.now() + 8 * 60 * 1000;
  let lastSeen: string[] = [];
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch(`${API}/api/agent/outputs`);
    const data = await res.json();
    const files = (data.files ?? []) as string[];
    const mine = files.filter((f) => f.includes(`local/${hexId}/`));
    if (mine.length > 0) {
      console.log("新产物出现:");
      for (const f of mine) console.log("  -", f);
      // 打印日志确认结束
      const logs = await fetch(`${API}/api/agent/logs?session_id=${encodeURIComponent(sessionData.session_id)}`).then((r) => r.json());
      if (logs.exists) {
        console.log("--- 运行日志尾部 ---");
        console.log(logs.entries.slice(-6).join("\n"));
      }
      process.exit(0);
    }
    if (files.length !== lastSeen.length) {
      console.log(`[poll] 产物总数 ${files.length}`);
      lastSeen = files;
    }
  }
  console.error("超时：8 分钟内未看到新产物");
  process.exit(2);
}

void main();
