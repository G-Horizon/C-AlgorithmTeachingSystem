/**
 * 追问选项协议单元测试（纯前端，不消耗 token）：
 * 验证 extractBrainstormOptions / stripBrainstormMarkers 对各种形状
 * （选项在/不在 question 标记内、多选项、空项、乱码换行、游离标记）的解析。
 */
import { extractBrainstormOptions, stripBrainstormMarkers } from "../frontend/src/agentPrompt";

function assert(name: string, cond: boolean) {
  console.log((cond ? "PASS " : "FAIL ") + name);
  if (!cond) process.exitCode = 1;
}

// ---- extractBrainstormOptions ----

// 基本：多个选项
assert(
  "多选项提取",
  JSON.stringify(extractBrainstormOptions("〔question〕怎么交换？〔option〕拖拽〔option〕点选〔/question〕")) ===
    JSON.stringify(["拖拽", "点选"]),
);

// 选项带前导换行/空格 → 裁剪
assert(
  "选项裁剪空白",
  JSON.stringify(extractBrainstormOptions("〔option〕 拖拽两数交换 \n〔option〕\t点选〔/option〕")) ===
    JSON.stringify(["拖拽两数交换", "点选"]),
);

// 空选项跳过
assert(
  "空选项跳过",
  JSON.stringify(extractBrainstormOptions("〔option〕〔/option〕〔option〕有效〔/option〕")) ===
    JSON.stringify(["有效"]),
);

// 无选项 → 空数组
assert("无选项返回空", extractBrainstormOptions("普通问题").length === 0);

// 跨行选项文本
assert(
  "跨行选项",
  JSON.stringify(extractBrainstormOptions("〔option〕先让孩子\n自己试一遍〔/option〕")) ===
    JSON.stringify(["先让孩子\n自己试一遍"]),
);

// ---- stripBrainstormMarkers ----

// question + option 标记全部剥掉，选项文本也不留在问题里
assert("剥 question+option", stripBrainstormMarkers("〔question〕怎么交换？〔option〕拖拽〔option〕点选〔/question〕") === "怎么交换？");

// 背景说明在 question 标记外，保留（问题文本也在气泡里）
assert(
  "保留标记外背景",
  stripBrainstormMarkers("背景：孩子卡在交换这步。\n〔question〕怎么交换？〔/question〕") ===
    "背景：孩子卡在交换这步。\n怎么交换？",
);

// 选项段整体移除（含文本）
assert("选项段整体移除", stripBrainstormMarkers("想要哪种？〔option〕A方案〔/option〕") === "想要哪种？");

// 游离（未配对）的 option 段整体移除（〔option〕后的文本算选项，不属于正文）
assert("游离标记剥掉", stripBrainstormMarkers("方案〔option〕A") === "方案");
assert("游离标记提取", JSON.stringify(extractBrainstormOptions("方案〔option〕A")) === JSON.stringify(["A"]));

// 末尾换行 trim
assert("trim", stripBrainstormMarkers("想让孩子做什么？\n") === "想让孩子做什么？");

// 纯选项无问题 → 空字符串
assert("纯选项得空串", stripBrainstormMarkers("〔option〕甲〔/option〕") === "");

console.log(process.exitCode ? "\n有 FAIL" : "\nALL PASS");
