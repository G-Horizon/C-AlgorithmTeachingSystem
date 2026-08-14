import { Code2, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAppSettings } from "./ThemeContext";
import type { Feedback } from "./stepEngine";

export type RoundInfo = {
  total: number;
  current: number;
  label: string;
};

export type RichLessonFrameProps = {
  title: string;
  eyebrow?: string;
  prompt: string;
  promptTone: Feedback["tone"] | "neutral";
  rounds?: RoundInfo | null;
  isPlaying: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onToggleDemo?: () => void;
  onReset?: () => void;
  playLabel?: string;
  feedback?: ReactNode;
  code?: string;
  activeCodeLine?: number;
  speedDelay: number;
  setSpeedDelay: (delay: number) => void;
  headerActions?: ReactNode;
  settingsPanel?: ReactNode;
  /** 画布下方的内容(选择区/队列等),放在 stage 之外避免被 canvas 遮挡 */
  belowStage?: ReactNode;
  children: ReactNode;
  /** 代码面板默认是否展开(展示页多实例时默认收起减轻负担) */
  codeDefaultOpen?: boolean;
};

const SPEED_OPTIONS = [
  { label: "慢速", delay: 1100 },
  { label: "标准", delay: 720 },
  { label: "快速", delay: 380 },
];

type MonacoCodeEditor = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

function RichCodePanel({
  code,
  activeCodeLine,
}: {
  code: string;
  activeCodeLine: number;
}) {
  const { settings } = useAppSettings();
  const editorRef = useRef<MonacoCodeEditor | null>(null);
  const monacoRef = useRef<MonacoApi | null>(null);
  const decorationIdsRef = useRef<string[]>([]);
  const [editorHeight, setEditorHeight] = useState(() => code.split("\n").length * 18 + 18);
  // Monaco 挂载完成标志：装饰 effect 必须等编辑器真正就绪后再应用高亮，
  // 否则首次打开（activeCodeLine 不变）时高亮永远不会出现（参考冒泡 V2 的 codeEditorMounted）。
  const [mounted, setMounted] = useState(false);
  const contentSizeDisposableRef = useRef<{ dispose: () => void } | null>(null);

  const handleMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setMounted(true);
    const updateHeight = () => {
      setEditorHeight(editor.getContentHeight() + 2);
    };
    updateHeight();
    contentSizeDisposableRef.current?.dispose();
    contentSizeDisposableRef.current = editor.onDidContentSizeChange(updateHeight);
  }, []);

  useEffect(() => {
    return () => {
      contentSizeDisposableRef.current?.dispose();
      contentSizeDisposableRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !mounted) return;
    const lines = code.split("\n").length;
    const activeLine = Math.min(Math.max(activeCodeLine, 1), lines);
    // deltaDecorations 的返回值必须存回 ref：它返回新装饰的 ID 列表，
    // 下一次调用传旧 ID 才能把上一次的高亮删掉。不存回会导致每次换行高亮
    // 只增不减、越积越多（多个残留高亮行）。
    decorationIdsRef.current = editor.deltaDecorations(decorationIdsRef.current, [
      {
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: {
          isWholeLine: true,
          className: "rich-monaco-active-line",
          lineNumberClassName: "rich-monaco-active-line-number",
          linesDecorationsClassName: "rich-monaco-active-gutter",
        },
      },
    ]);
    editor.revealLineInCenterIfOutsideViewport(activeLine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, activeCodeLine, code]);

  return (
    <div className="rich-code" aria-label="C++ 代码" data-active-code-line={activeCodeLine}>
      <div className="rich-code-label">代码正在做什么（高亮行）</div>
      <div className="rich-monaco-editor">
        <Editor
          height={editorHeight}
          language="cpp"
          theme={settings.theme === "dark" ? "bubble-dark" : "bubble-light"}
          value={code}
          loading={null}
          options={{
            automaticLayout: true,
            ariaLabel: "C++ 代码",
            contextmenu: false,
            folding: false,
            glyphMargin: false,
            lineDecorationsWidth: 8,
            lineNumbers: "on",
            lineNumbersMinChars: 2,
            minimap: { enabled: false },
            padding: { top: 8, bottom: 8 },
            readOnly: true,
            renderLineHighlight: "none",
            scrollBeyondLastLine: false,
            selectOnLineNumbers: false,
            wordWrap: "on",
            wrappingIndent: "same",
          }}
          onMount={handleMount}
        />
      </div>
    </div>
  );
}

export default function RichLessonFrame({
  title,
  eyebrow = "互动课时",
  prompt,
  promptTone,
  rounds,
  isPlaying,
  onPrevious,
  onNext,
  onToggleDemo,
  onReset,
  playLabel = isPlaying ? "暂停演示" : "观看演示",
  feedback,
  code,
  activeCodeLine,
  speedDelay,
  setSpeedDelay,
  headerActions,
  settingsPanel,
  belowStage,
  children,
  codeDefaultOpen = true,
}: RichLessonFrameProps) {
  const [codeOpen, setCodeOpen] = useState(codeDefaultOpen && Boolean(code));

  return (
    <section className="rich-lab" aria-label={title} data-tone={promptTone}>
      <header className="rich-lab-head">
        <div>
          <p className="rich-lab-eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
        </div>
        <div className="rich-lab-head-actions">
          {code && (
            <button
              type="button"
              aria-pressed={codeOpen}
              onClick={() => setCodeOpen((current) => !current)}
            >
              <Code2 size={18} />
              {codeOpen ? "收起代码" : "看看代码"}
            </button>
          )}
          {headerActions}
        </div>
      </header>

      {rounds && rounds.total > 0 && (
        <div className="rich-lab-rounds" aria-label={rounds.label}>
          {Array.from({ length: rounds.total }, (_, index) => index + 1).map((round) => {
            const done = rounds.current > round;
            const active = rounds.current === round;
            return (
              <span
                key={round}
                className={`rich-lab-round-dot ${done ? "done" : ""} ${active ? "active" : ""}`}
                aria-label={`第 ${round} 个${done ? "，已完成" : ""}`}
              >
                {done ? "✓" : round}
              </span>
            );
          })}
          <span className="rich-lab-round-label">{rounds.label}</span>
        </div>
      )}

      <p className={`rich-lab-prompt rich-lab-prompt-${promptTone}`} aria-live="polite">
        {prompt}
      </p>

      <div className="rich-lab-workspace">
        <div className="rich-lab-interaction">
          <div className="pixi-stage-host rich-lab-stage" role="application" aria-label={prompt}>
            {children}
          </div>

          {belowStage}

          <div className="rich-lab-actions" aria-label="互动控制">
            <button type="button" onClick={onPrevious} disabled={!onPrevious} aria-label="上一步">
              <SkipBack size={20} />
              上一步
            </button>
            <button type="button" onClick={onNext} disabled={!onNext} aria-label="下一步">
              下一步
              <SkipForward size={20} />
            </button>
            {onToggleDemo && (
              <button
                type="button"
                className="rich-lab-primary"
                onClick={onToggleDemo}
                aria-label={playLabel}
              >
                {isPlaying ? <Pause size={22} /> : <Play size={22} />}
                {playLabel}
              </button>
            )}
            <button type="button" onClick={onReset} aria-label="重新开始">
              <RotateCcw size={20} />
              重新开始
            </button>
          </div>

          {feedback && <div className="rich-lab-feedback" aria-live="polite">{feedback}</div>}
        </div>

        {codeOpen && code && (
          <div className="rich-lab-code" data-active-code-line={activeCodeLine}>
            <RichCodePanel code={code} activeCodeLine={activeCodeLine ?? 1} />
            <div className="rich-lab-settings">
              <div className="rich-lab-speed" aria-label="演示速度">
                {SPEED_OPTIONS.map((option) => (
                  <button
                    type="button"
                    className={speedDelay === option.delay ? "active" : ""}
                    key={option.label}
                    onClick={() => setSpeedDelay(option.delay)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {settingsPanel}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
