/**
 * agentEventMapping 追问阶段单元测试（纯前端，不消耗 token）：
 * 验证 brainstormActive 下文本累积、session.idle → turnEnded（不置 done）、
 * resetBrainstormTurn / endBrainstorm 的语义切换。
 */
import {
  activateBrainstorm,
  commitBrainstormTurn,
  createInitialState,
  endBrainstorm,
  parseSseData,
  reduceAgentEvent,
  resetBrainstormTurn,
} from "../frontend/src/agentEventMapping";

const SID = "s1";
function evt(obj: unknown) {
  return parseSseData(JSON.stringify(obj)) as NonNullable<ReturnType<typeof parseSseData>>;
}
function updated(mid: string) {
  return evt({ type: "message.updated", properties: { sessionID: SID, info: { id: mid, role: "assistant" } } });
}
function textPart(pid: string, mid: string, text: string) {
  return evt({ type: "message.part.updated", properties: { sessionID: SID, part: { id: pid, type: "text", text, messageID: mid } } });
}
function idle() {
  return evt({ type: "session.idle", properties: { sessionID: SID } });
}

function assert(name: string, cond: boolean) {
  console.log((cond ? "PASS " : "FAIL ") + name);
  if (!cond) process.exitCode = 1;
}

let s = createInitialState("elicit");
assert("初始非 brainstorm", !s.brainstormActive && !s.brainstormTurnEnded && !s.done);
s = activateBrainstorm(s);
assert("activateBrainstorm 后 active", s.brainstormActive);

// 第一轮：assistant 文本流式累积
s = reduceAgentEvent(s, updated("m1"), SID);
s = reduceAgentEvent(s, textPart("p1", "m1", "〔question〕小朋友之前学过数组吗？〔/question〕"), SID);
assert("第一轮 pending 含问题文本", s.brainstormPendingText.includes("小朋友之前学过数组吗"));
assert("第一轮 pending 保留标记", s.brainstormPendingText.includes("〔question〕"));

// session.idle：本轮结束，但不置 done
s = reduceAgentEvent(s, idle(), SID);
assert("idle 后 turnEnded", s.brainstormTurnEnded);
assert("idle 后仍未 done（brainstorm 语义）", !s.done);

// commitBrainstormTurn：清 pending 但保留 turnEnded
s = commitBrainstormTurn(s);
assert("commit 清 pending", s.brainstormPendingText === "");
assert("commit 保留 turnEnded", s.brainstormTurnEnded);

// 第二轮：reset 后新文本
s = resetBrainstormTurn(s);
assert("reset 清 turnEnded", !s.brainstormTurnEnded);
s = reduceAgentEvent(s, updated("m2"), SID);
s = reduceAgentEvent(s, textPart("p2", "m2", "〔question〕想让孩子拖拽还是点选？〔/question〕"), SID);
assert("第二轮 pending 为新问题", s.brainstormPendingText.includes("拖拽还是点选"));
assert("第二轮不混入第一轮", !s.brainstormPendingText.includes("数组"));
s = reduceAgentEvent(s, idle(), SID);
assert("第二轮 idle 后 turnEnded", s.brainstormTurnEnded);

// endBrainstorm：进入生成，session.idle 恢复 done 语义
s = endBrainstorm(s);
assert("endBrainstorm 后非 active", !s.brainstormActive);
s = reduceAgentEvent(s, idle(), SID);
assert("生成阶段 idle 置 done", s.done);

// 话题短名：〔title〕…〔/title〕 提取（分片到达也能聚合到完整标题）
let g = createInitialState("elicit");
g = reduceAgentEvent(g, updated("m9"), SID);
g = reduceAgentEvent(g, textPart("p9", "m9", "〔verify✓〕完成。\n〔title〕冒泡排序的交"), SID);
assert("标题分片未提前截断", g.generatedTitle === "", "首片未含收尾标记不应写入");
g = reduceAgentEvent(g, textPart("p10", "m9", "换次数〔/title〕"), SID);
assert("标题完整提取", g.generatedTitle === "冒泡排序的交换次数", `got=${g.generatedTitle}`);
// 去标点 + 只取首个
let g2 = createInitialState("elicit");
g2 = reduceAgentEvent(g2, updated("m10"), SID);
g2 = reduceAgentEvent(g2, textPart("p11", "m10", "〔title〕 贪心·活动选择！〔/title〕〔title〕第二个〔/title〕"), SID);
assert("标题去标点且只取首个", g2.generatedTitle === "贪心·活动选择", `got=${g2.generatedTitle}`);

console.log(process.exitCode ? "\n有 FAIL" : "\nALL PASS");
