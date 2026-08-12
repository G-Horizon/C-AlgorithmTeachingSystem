/**
 * 校验全部现有 InteractionSpec 生成器（Skill verify 步的终端入口）。
 * 运行：npx tsx scripts/check_specs.ts
 * 任何 spec 存在 error 级问题则以非 0 退出。
 */
import { SPEC_REGISTRY } from "../frontend/src/specRegistry";
import { validateAll, type ValidationIssue } from "../frontend/src/specValidation";

const entries = SPEC_REGISTRY.map((entry) => ({ name: entry.id, spec: entry.make() }));

const results = validateAll(entries);

let totalErrors = 0;
let totalWarns = 0;

console.log("Spec 校验报告（规则见 specValidation.ts）\n");
for (const { name, spec, result } of results) {
  const errors = result.issues.filter((i) => i.severity === "error");
  const warns = result.issues.filter((i) => i.severity === "warn");
  totalErrors += errors.length;
  totalWarns += warns.length;
  const mark = errors.length === 0 ? "PASS" : "FAIL";
  console.log(`[${mark}] ${name}  renderer=${spec.renderer}  步数=${result.stepCount}  error=${errors.length}  warn=${warns.length}`);

  for (const issue of result.issues) {
    const step = issue.stepId ? ` (step ${issue.stepId})` : "";
    console.log(`      ${issue.severity === "error" ? "✕" : "△"} 规则${issue.rule}${step}: ${issue.message}`);
  }
}

console.log(`\n汇总：${results.length} 个 spec，error ${totalErrors} 个，warn ${totalWarns} 个。`);
if (totalErrors > 0) {
  console.log("存在 error 级问题，请修复后再接入。");
  process.exit(1);
}
