/**
 * 校验全部现有 InteractionSpec 生成器（Skill verify 步的终端入口）。
 * 运行：npx tsx scripts/check_specs.ts
 * 覆盖两类产物：
 * 1. specRegistry 注册的课时 spec（人工维护）
 * 2. frontend/src/agent-output/** 下的 Agent 生成产物（新生成的也要能过校验）
 * 任何 spec 存在 error 级问题则以非 0 退出。
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { SPEC_REGISTRY } from "../frontend/src/specRegistry";
import { validateAll, type ValidationIssue } from "../frontend/src/specValidation";

const AGENT_OUTPUT_DIR = join(process.cwd(), "frontend", "src", "agent-output");

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listTsFiles(p));
    else if (name.endsWith(".ts")) out.push(p);
  }
  return out;
}

type Entry = { name: string; make: () => import("../frontend/src/interactionSpec").InteractionSpec };

/** 从模块里找 createXxxSpec 导出（与 AgentOutputGalleryPage 一致）。 */
function findCreateSpec(mod: Record<string, unknown>) {
  const fn = Object.entries(mod).find(
    ([key, value]) => /^create[A-Za-z]+Spec$/.test(key) && typeof value === "function",
  );
  return fn ? (fn[1] as (...args: never[]) => import("../frontend/src/interactionSpec").InteractionSpec) : null;
}

async function collectAgentOutputEntries(): Promise<Entry[]> {
  if (!statSync(AGENT_OUTPUT_DIR, { throwIfNoEntry: false })?.isDirectory()) return [];
  const entries: Entry[] = [];
  for (const file of listTsFiles(AGENT_OUTPUT_DIR)) {
    try {
      const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
      const create = findCreateSpec(mod);
      if (!create) continue;
      entries.push({ name: `agent-output/${relative(AGENT_OUTPUT_DIR, file).replace(/\\/g, "/")}`, make: () => create() });
    } catch (error) {
      // import 失败本身就是要暴露的问题：单独记一条，不让整个脚本崩掉
      entries.push({
        name: `agent-output/${relative(AGENT_OUTPUT_DIR, file).replace(/\\/g, "/")}`,
        make: () => {
          throw error instanceof Error ? error : new Error(String(error));
        },
      });
    }
  }
  return entries;
}

async function main() {
  const registryEntries = SPEC_REGISTRY.map((entry) => ({ name: entry.id, spec: entry.make() }));
  const agentEntries = (await collectAgentOutputEntries()).map((entry) => {
    try {
      return { name: entry.name, spec: entry.make() };
    } catch (error) {
      return { name: entry.name, spec: null as never, importError: String((error as Error).message) };
    }
  });

  const results = validateAll(registryEntries);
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

  // Agent 产物：逐个独立校验（import 失败或 create 缺失也算 error）
  console.log("");
  for (const entry of agentEntries) {
    if ("importError" in entry) {
      totalErrors += 1;
      console.log(`[FAIL] ${entry.name}  import 失败：${entry.importError}`);
      continue;
    }
    const result = validateSpecSafe(entry.spec);
    const errors = result?.issues.filter((i) => i.severity === "error") ?? [];
    const warns = result?.issues.filter((i) => i.severity === "warn") ?? [];
    totalErrors += errors.length;
    totalWarns += warns.length;
    const mark = errors.length === 0 ? "PASS" : "FAIL";
    console.log(`[${mark}] ${entry.name}  renderer=${entry.spec?.renderer}  步数=${result?.stepCount ?? "?"}  error=${errors.length}  warn=${warns.length}`);
    for (const issue of errors ?? []) {
      const step = issue.stepId ? ` (step ${issue.stepId})` : "";
      console.log(`      ✕ 规则${issue.rule}${step}: ${issue.message}`);
    }
  }

  console.log(`\n汇总：registry ${registryEntries.length} + agent-output ${agentEntries.length} 个，error ${totalErrors} 个，warn ${totalWarns} 个。`);
  if (totalErrors > 0) {
    console.log("存在 error 级问题，请修复后再接入。");
    process.exit(1);
  }
}

// 单条校验不炸掉整个扫描（make 抛错也转成 issues）
function validateSpecSafe(spec: unknown) {
  try {
    return validateAll([{ name: "x", spec: spec as Parameters<typeof validateAll>[0][number]["spec"] }])[0].result;
  } catch (error) {
    return {
      issues: [{ severity: "error", rule: 0, message: `校验时抛异常：${(error as Error).message}` } as ValidationIssue],
      stepCount: 0,
      ok: false,
    };
  }
}

void main();
