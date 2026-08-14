import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, CheckCircle2, ChevronRight, FlaskConical, Loader2 } from "lucide-react";
import SpecRenderer from "./SpecRenderer";
import { validateSpec, type ValidationIssue } from "./specValidation";
import type { InteractionSpec } from "./interactionSpec";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

/** 动态加载 agent-output/ 下产物 spec 模块（含 <hex>/ 子目录）。glob 是构建/首载时的快照，
 *  运行时新生成的产物不在里面，故产物列表以实时后端列表为主、glob 兜底。 */
const AGENT_OUTPUT_MODULES = import.meta.glob("./agent-output/**/*.ts");

/** 从文件路径推断展示名（去掉 insertion-sort- 前缀和 hex 目录，还原为中文可读名）。 */
function displayName(file: string): string {
  const base = file.replace(/^.*\//, "").replace(/^insertion-sort-?/, "").replace(/\.ts$/, "");
  return base || "插入排序";
}

/** 是否在隔离子目录（agent-output/<hex>/）里——新生成的产物放这里。 */
function isIsolated(file: string): boolean {
  return file.includes("/");
}

/** 从模块里找 createXxxSpec 导出。 */
function findCreateSpec(mod: Record<string, unknown>): ((...args: never[]) => InteractionSpec) | null {
  const fn = Object.entries(mod).find(([key, value]) => /^create[A-Za-z]+Spec$/.test(key) && typeof value === "function");
  return fn ? (fn[1] as (...args: never[]) => InteractionSpec) : null;
}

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

export default function AgentOutputGalleryPage() {
  // glob 快照：只含构建/首载时已存在的产物
  const globFiles = useMemo(
    () => Object.keys(AGENT_OUTPUT_MODULES).map((key) => key.replace(/^\.\/agent-output\//, "")),
    [],
  );
  // 后端实时产物列表（含本次运行刚写入的文件）；拿不到时回退 glob 快照
  const [liveFiles, setLiveFiles] = useState<string[] | null>(null);
  const [liveReady, setLiveReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/agent/outputs`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data) => {
        if (!cancelled) setLiveFiles(Array.isArray(data?.files) ? data.files : null);
      })
      .catch(() => {
        if (!cancelled) setLiveFiles(null);
      })
      .finally(() => {
        if (!cancelled) setLiveReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 展示列表 = 实时列表 ∪ glob 快照（并集：新产物能被看到，历史产物不消失），按 hex 目录倒序
  const files = useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const file of [...(liveFiles ?? []), ...globFiles]) {
      if (!seen.has(file)) {
        seen.add(file);
        merged.push(file);
      }
    }
    return merged.sort((a, b) => {
      const aIso = isIsolated(a);
      const bIso = isIsolated(b);
      if (aIso && !bIso) return -1;
      if (!aIso && bIso) return 1;
      if (aIso && bIso) {
        // 同 hex 内按文件名；不同 hex 按目录名倒序（时间戳前缀的 hex，新的优先）
        const aDir = a.split("/").slice(-2)[0];
        const bDir = b.split("/").slice(-2)[0];
        const aFile = a.split("/").pop() ?? "";
        const bFile = b.split("/").pop() ?? "";
        if (aDir !== bDir) return bDir.localeCompare(aDir);
        return aFile.localeCompare(bFile);
      }
      return a.localeCompare(b);
    });
  }, [liveFiles, globFiles]);
  // 支持 ?file=xxx 直接定位到指定产物（生成完成后点击进入，直接看到交互）
  const [searchParams] = useSearchParams();
  const urlFile = searchParams.get("file");
  const [selected, setSelected] = useState<string>(urlFile ?? "");
  const [state, setState] = useState<{ spec?: InteractionSpec; issues: ValidationIssue[]; loading: boolean; error?: string }>({
    issues: [],
    loading: false,
  });

  const loadSpec = async (file: string) => {
    setSelected(file);
    setState({ issues: [], loading: true, error: undefined });
    try {
      let mod: Record<string, unknown>;
      const loader = AGENT_OUTPUT_MODULES[`./agent-output/${file}`];
      if (loader) {
        mod = (await loader()) as Record<string, unknown>;
      } else {
        // 运行时新产物不在 glob 快照里：dev 下按模块 URL 动态加载
        mod = (await import(/* @vite-ignore */ `./agent-output/${file}`)) as Record<string, unknown>;
      }
      const create = findCreateSpec(mod);
      if (!create) {
        setState({ issues: [], loading: false, error: "该产物没有导出 create*Spec 函数。" });
        return;
      }
      const spec = create();
      const result = validateSpec(spec);
      setState({ spec, issues: result.issues, loading: false, error: undefined });
    } catch (error) {
      setState({ issues: [], loading: false, error: `加载产物失败：${(error as Error).message}` });
    }
  };

  // 等实时列表就绪（能确认 ?file 所指的本次运行产物）后再加载交互，避免落到旧快照的 files[0]
  useEffect(() => {
    if (!liveReady) return;
    const target = urlFile && files.includes(urlFile) ? urlFile : (files[0] ?? "");
    if (target) void loadSpec(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlFile, liveReady, files.join(",")]);

  const errorCount = state.issues.filter((i) => i.severity === "error").length;

  return (
    <main className="agent-output-page">
      <header className="showcase-page-head">
        <p className="eyebrow">Agent 产物 · 直接交互</p>
        <h2>Agent 产物交互页</h2>
        <p>
          左侧是 Agent 生成的 spec 产物，点选后在右侧用对应渲染器直接交互体验。
          产物来自 <code>frontend/src/agent-output/</code>，未注册课时（保留旧版原则）。
        </p>
      </header>

      <div className="agent-output-layout">
        <aside className="agent-output-side" aria-label="产物列表">
          <div className="agent-output-side-title">
            <Bot size={16} />
            <strong>产物列表（{files.length}）</strong>
          </div>
          <ul className="agent-output-list">
            {files.map((file) => (
              <li key={file}>
                <button
                  type="button"
                  className={`agent-output-item ${selected === file ? "selected" : ""}`}
                  onClick={() => loadSpec(file)}
                >
                  <span className="agent-output-item-name">{displayName(file)}</span>
                  <span className="agent-output-item-file">{file}</span>
                  <ChevronRight size={14} className="agent-output-item-caret" />
                </button>
              </li>
            ))}
          </ul>
          <Link className="generate-output-link" to="/interactive/spec-lab">
            <FlaskConical size={16} />
            去 SpecLab 校验
          </Link>
        </aside>

        <section className="agent-output-preview" aria-label="交互预览">
          {state.loading && (
            <div className="agent-output-loading">
              <Loader2 className="spin" size={22} />
              正在加载产物…
            </div>
          )}
          {state.error && (
            <p className="generate-error" role="alert">
              {state.error}
            </p>
          )}
          {state.spec && !state.loading && (
            <>
              <div className="agent-output-spec-head">
                <strong>{state.spec.title}</strong>
                <span className="agent-output-renderer">{state.spec.renderer}</span>
                {errorCount === 0 ? (
                  <span className="agent-output-ok">
                    <CheckCircle2 size={14} /> 校验通过
                  </span>
                ) : (
                  <span className="agent-output-fail">校验 {errorCount} 处错误</span>
                )}
              </div>
              <div className="agent-output-stage">
                <div className="agent-output-fade" key={state.spec.id}>
                  <SpecPreviewBoundary>
                    <SpecRenderer spec={state.spec} />
                  </SpecPreviewBoundary>
                </div>
              </div>
            </>
          )}
          {!state.loading && !state.error && !state.spec && (
            <div className="agent-output-empty">
              <Bot size={28} />
              <p>选择左侧一个产物开始交互。</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
