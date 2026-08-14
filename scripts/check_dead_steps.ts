/**
 * 验收增强：检查每个 spec 是否有"死步骤"——即 kind 属于交互类（模板会显示柱体但无操作区）
 * 却没有任何 expectedAction 的步骤。死步骤会让用户"点了没反应"，尤其集中在第一步最伤体验。
 *
 * 规则 13（新增）：含 kind="compare"（sequence）且无 expectedAction 的步骤，若它前面紧邻也是
 * compare 且无 expectedAction，会导致连点两下死区。这里只报告，不判定 error——真正的验收
 * 是浏览器实测（verify_spec_interactive.py），死步骤由模板层改为"第一步强制可交互"兜底。
 */
import { validateAll } from "../frontend/src/specValidation";

// 直接复用 check_specs 的扫描逻辑
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { SPEC_REGISTRY } from "../frontend/src/specRegistry";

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

function findCreateSpec(mod: Record<string, unknown>) {
  const fn = Object.entries(mod).find(([k, v]) => /^create[A-Za-z]+Spec$/.test(k) && typeof v === "function");
  return fn ? (fn[1] as (...a: never[]) => import("../frontend/src/interactionSpec").InteractionSpec) : null;
}

async function main() {
  const results: Array<{ name: string; renderer: string; deadSteps: string[] }> = [];
  const entries: Array<{ name: string; make: () => import("../frontend/src/interactionSpec").InteractionSpec }> = [];

  for (const e of SPEC_REGISTRY) entries.push({ name: e.id, make: e.make });
  if (statSync(AGENT_OUTPUT_DIR, { throwIfNoEntry: false })?.isDirectory()) {
    for (const file of listTsFiles(AGENT_OUTPUT_DIR)) {
      try {
        const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
        const create = findCreateSpec(mod);
        if (create) entries.push({ name: `agent-output/${relative(AGENT_OUTPUT_DIR, file).replace(/\\/g, "/")}`, make: () => create() });
      } catch (e) {
        results.push({ name: `agent-output/${relative(AGENT_OUTPUT_DIR, file).replace(/\\/g, "/")}`, renderer: "import-error", deadSteps: [`${(e as Error).message}`] });
      }
    }
  }

  for (const e of entries) {
    let spec;
    try { spec = e.make(); } catch (err) {
      results.push({ name: e.name, renderer: "make-error", deadSteps: [`${(err as Error).message}`] });
      continue;
    }
    const dead: string[] = [];
    // sequence 的交互步是 compare；若 compare 步无 expectedAction 且不是第一步之后必有的纯展示，记为死步骤
    for (const s of spec.steps) {
      const interactive = spec.renderer === "sequence" ? s.kind === "compare" : s.expectedAction !== undefined;
      if (interactive && !s.expectedAction) {
        dead.push(`${s.id}(${s.message})`);
      }
    }
    results.push({ name: e.name, renderer: spec.renderer, deadSteps: dead });
  }

  results.sort((a, b) => b.deadSteps.length - a.deadSteps.length);
  let totalDead = 0;
  for (const r of results) {
    totalDead += r.deadSteps.length;
    const mark = r.deadSteps.length > 0 ? "⚠" : "·";
    console.log(`${mark} ${r.name}  renderer=${r.renderer}  死步骤=${r.deadSteps.length}`);
    for (const d of r.deadSteps.slice(0, 4)) console.log(`      - ${d}`);
  }
  console.log(`\n共 ${results.length} 个 spec，死步骤累计 ${totalDead} 个。`);
}

void main();
