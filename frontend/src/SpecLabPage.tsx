import { Component, useMemo, useState, type ReactNode } from "react";
import { SPEC_REGISTRY, type SpecRegistryEntry } from "./specRegistry";
import type { InteractionSpec } from "./interactionSpec";
import { validateSpec, type ValidationIssue, type ValidationResult } from "./specValidation";
import SpecRenderer from "./SpecRenderer";

class SpecPreviewBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: (error as Error).message };
  }

  render() {
    if (this.state.error) {
      return <p className="spec-lab-render-error">预览渲染失败：{this.state.error}</p>;
    }
    return this.props.children;
  }
}

function IssueList({ issues }: { issues: ValidationIssue[] }) {
  if (issues.length === 0) {
    return <p className="spec-lab-clean">校验通过 ✓（无 error / warn）</p>;
  }
  return (
    <ul className="spec-lab-issues">
      {issues.map((issue, index) => (
        <li key={index} className={`spec-lab-issue spec-lab-issue-${issue.severity}`}>
          <span className="spec-lab-issue-rule">规则{issue.rule}</span>
          {issue.severity === "error" ? "✕" : "△"}
          {issue.stepId ? `（${issue.stepId}）` : ""} {issue.message}
        </li>
      ))}
    </ul>
  );
}

function EntryCard({ entry, result }: { entry: SpecRegistryEntry; result: ValidationResult }) {
  const errorCount = result.issues.filter((issue) => issue.severity === "error").length;
  return (
    <section className={`spec-lab-card ${result.ok ? "spec-lab-card-ok" : "spec-lab-card-fail"}`}>
      <header className="spec-lab-card-head">
        <h3>{entry.label}</h3>
        <span className="spec-lab-badge">{entry.renderer}</span>
        <span className={`spec-lab-result ${result.ok ? "is-ok" : "is-fail"}`}>{result.ok ? "PASS" : "FAIL"}</span>
        <span className="spec-lab-meta">{result.stepCount} 步 · error {errorCount} · warn {result.issues.length - errorCount}</span>
      </header>
      <IssueList issues={result.issues} />
    </section>
  );
}

const SAMPLE_JSON = `{
  "id": "paste-example",
  "title": "粘贴的 spec",
  "renderer": "sequence",
  "initialState": { "items": [{ "id": "a", "value": 2 }, { "id": "b", "value": 1 }] },
  "code": "int main() { return 0; }",
  "steps": [
    { "id": "s0", "kind": "ready", "state": { "items": [{ "id": "a", "value": 2 }, { "id": "b", "value": 1 }] }, "activeTargets": [], "message": "先看看这两个数。", "codeLine": 1 },
    { "id": "s1", "kind": "compare", "state": { "items": [{ "id": "a", "value": 2 }, { "id": "b", "value": 1 }] }, "activeTargets": ["a", "b"], "message": "左边更大，向右交换。", "codeLine": 1, "expectedAction": { "type": "swap", "target": "a" } },
    { "id": "s2", "kind": "complete", "state": { "items": [{ "id": "b", "value": 1 }, { "id": "a", "value": 2 }] }, "activeTargets": [], "message": "完成！", "codeLine": 1 }
  ],
  "controls": { "previous": true, "next": true, "autoplay": true, "reset": true }
}`;

export default function SpecLabPage() {
  const results = useMemo(
    () => SPEC_REGISTRY.map((entry) => ({ entry, result: validateSpec(entry.make()) })),
    [],
  );
  const allOk = results.every(({ result }) => result.ok);

  const [json, setJson] = useState(SAMPLE_JSON);
  const [pasteResult, setPasteResult] = useState<{ spec?: InteractionSpec; issues: ValidationIssue[]; parseError?: string }>({ issues: [] });
  const [previewToken, setPreviewToken] = useState(0);

  const handleCheck = () => {
    let parsed: InteractionSpec;
    try {
      parsed = JSON.parse(json) as InteractionSpec;
    } catch (error) {
      setPasteResult({ issues: [], parseError: `JSON 解析失败：${(error as Error).message}` });
      return;
    }
    const result = validateSpec(parsed);
    setPasteResult({ spec: parsed, issues: result.issues });
    setPreviewToken((current) => current + 1);
  };

  const hasPasteError = pasteResult.issues.some((issue) => issue.severity === "error");

  return (
    <main className="spec-lab-page">
      <header className="showcase-page-head">
        <p className="eyebrow">Skill 生成链路 · verify 入口</p>
        <h2>Spec 校验台（SpecLab）</h2>
        <p>
          上半：7 个现有 spec 逐条校验；下半：粘贴 Skill 产出的 spec JSON，校验通过后用通用渲染开关直接预览。
          终端校验可用 <code>npx tsx scripts/check_specs.ts</code>。
        </p>
      </header>

      <section className="spec-lab-summary">
        {allOk ? "全部通过 ✓（error 0 / warn 0）" : "有 spec 未通过，见下方明细"}
      </section>

      <div className="spec-lab-grid">
        {results.map(({ entry, result }) => (
          <EntryCard key={entry.id} entry={entry} result={result} />
        ))}
      </div>

      <section className="spec-lab-paste">
        <h3>粘贴 spec JSON 校验 + 预览</h3>
        <textarea className="spec-lab-textarea" value={json} onChange={(event) => setJson(event.target.value)} spellCheck={false} />
        <div className="spec-lab-paste-actions">
          <button type="button" className="spec-lab-check-btn" onClick={handleCheck}>
            校验并预览
          </button>
          <button type="button" className="spec-lab-reset-btn" onClick={() => setJson(SAMPLE_JSON)}>
            恢复示例
          </button>
        </div>
        {pasteResult.parseError && <p className="spec-lab-parse-error">{pasteResult.parseError}</p>}
        {pasteResult.spec && (
          <>
            <IssueList issues={pasteResult.issues} />
            {!hasPasteError && (
              <div className="spec-lab-preview">
                <SpecPreviewBoundary key={previewToken}>
                  <SpecRenderer spec={pasteResult.spec} />
                </SpecPreviewBoundary>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
