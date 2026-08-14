/**
 * agentEventMapping 视频生成模式（六步）单元测试（纯前端，不消耗 token）：
 * 验证 video 模式的六步序列、〔skeleton-match〕/〔render〕 标记的动态补步与
 * done 判定（末步 verify done → done=true），以及话题短名提取。
 *
 * 运行：npx tsx scripts/test_video_mode_reducer.ts
 */
import {
  createInitialState,
  parseSseData,
  reduceAgentEvent,
} from "../frontend/src/agentEventMapping";

const SID = "v1";
function evt(obj: unknown) {
  return parseSseData(JSON.stringify(obj)) as NonNullable<ReturnType<typeof parseSseData>>;
}
function updated(mid: string) {
  return evt({ type: "message.updated", properties: { sessionID: SID, info: { id: mid, role: "assistant" } } });
}
function textPart(pid: string, mid: string, text: string) {
  return evt({
    type: "message.part.updated",
    properties: { sessionID: SID, part: { id: pid, type: "text", text, messageID: mid } },
  });
}

function assert(name: string, cond: boolean, extra?: string) {
  console.log((cond ? "PASS " : "FAIL ") + name + (extra ? ` — ${extra}` : ""));
  if (!cond) process.exitCode = 1;
}

/** 一步：发回合开始 + 一段含 开始标记/摘要/结束标记 的文本。 */
function runStep(s: ReturnType<typeof createInitialState>, i: number, key: string, summary: string) {
  s = reduceAgentEvent(s, updated(`m${i}`), SID);
  s = reduceAgentEvent(s, textPart(`p${i}`, `m${i}`, `〔${key}〕${summary}〔${key}✓〕完成`), SID);
  return s;
}

let s = createInitialState("video");
assert("video 初始非 done 且无步骤", !s.done && s.steps.length === 0);

s = runStep(s, 1, "elicit", "明确目标：比较排序，孩子看冒泡过程");
assert("elicit 步显示", s.steps.length === 1 && s.steps[0] === "elicit");
assert("elicit 已 done", s.statuses.elicit === "done");
assert("elicit 摘要记录", (s.summaries.elicit ?? "").length > 0);

s = runStep(s, 2, "design-doc", "整理六段设计文档");
assert("design-doc 步显示", s.steps.includes("design-doc"));

s = runStep(s, 3, "skeleton-match", "按呈现层设计选 A 数组排序骨架");
assert("skeleton-match 步显示", s.steps.includes("skeleton-match"));
assert("skeleton-match done", s.statuses["skeleton-match"] === "done");
assert("未提前出现 render", !s.steps.includes("render"));
assert("六步未提前完成", !s.done);

s = runStep(s, 4, "produce", "写场景源码");
assert("produce 步显示", s.steps.includes("produce"));
assert("render 仍未出现", !s.steps.includes("render"));

s = runStep(s, 5, "render", "渲染 480p15 到 media");
assert("render 步显示且 done", s.statuses.render === "done");
assert("render 位于序列第 5 步", s.steps.indexOf("render") === 4);
assert("verify 未提前出现", !s.steps.includes("verify"));

s = runStep(s, 6, "verify", "自验无 P0/P1");
assert("verify 步显示且 done", s.statuses.verify === "done");
assert("六步完整", s.steps.length === 6);
assert("全部完成后 done", s.done);
assert("标题暂未生成", s.generatedTitle === "");

// 话题短名：video 模式同样提取
let g = createInitialState("video");
g = reduceAgentEvent(g, updated("m9"), SID);
g = reduceAgentEvent(g, textPart("p9", "m9", "〔verify✓〕完成。\n〔title〕冒泡排序的过程动画〔/title〕"), SID);
assert("video 标题提取", g.generatedTitle === "冒泡排序的过程动画", `got=${g.generatedTitle}`);

// 跳步兜底：模型跳过 render 直接从 produce 跳到 verify（异常场景不卡死）
let h = createInitialState("video");
h = reduceAgentEvent(h, updated("m1"), SID);
h = reduceAgentEvent(h, textPart("p1", "m1", "〔elicit〕…〔elicit✓〕"), SID);
h = reduceAgentEvent(h, textPart("p2", "m1", "〔produce〕…〔produce✓〕"), SID);
h = reduceAgentEvent(h, textPart("p3", "m1", "〔verify〕…〔verify✓〕"), SID);
assert("跳步后步骤链完整", h.steps.includes("skeleton-match") && h.steps.includes("render"));
assert("跳过的步被补 done", h.statuses["skeleton-match"] === "done" && h.statuses.render === "done");
assert("跳步后仍 done", h.done);

console.log("视频六步 reducer 冒烟结束");
