import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { ReactNode } from "react";

export type LessonProgress = {
  current: number;
  total: number;
  label?: string;
};

export type LessonControls = {
  previous?: boolean;
  next?: boolean;
  autoplay?: boolean;
  reset?: boolean;
};

type InteractiveLessonShellProps = {
  title: string;
  eyebrow?: string;
  description?: string;
  prompt: string;
  progress?: LessonProgress;
  controls?: LessonControls;
  isPlaying?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onToggleAutoplay?: () => void;
  onReset?: () => void;
  code?: string;
  activeCodeLine?: number;
  feedback?: ReactNode;
  children: ReactNode;
  toolbar?: ReactNode;
};

export default function InteractiveLessonShell({
  title,
  eyebrow = "互动课时",
  description,
  prompt,
  progress,
  controls = {},
  isPlaying = false,
  onPrevious,
  onNext,
  onToggleAutoplay,
  onReset,
  code,
  activeCodeLine,
  feedback,
  children,
  toolbar,
}: InteractiveLessonShellProps) {
  const progressPercent = progress
    ? Math.min(100, Math.max(0, (progress.current / Math.max(1, progress.total)) * 100))
    : 0;

  return (
    <section className="interactive-lesson-shell" aria-label={title}>
      <header className="interactive-lesson-header">
        <div>
          <p className="interactive-lesson-eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
          {description && <p className="interactive-lesson-description">{description}</p>}
        </div>
        {toolbar && <div className="interactive-lesson-toolbar">{toolbar}</div>}
      </header>

      <div className="interactive-lesson-prompt" role="status" aria-live="polite">
        <span className="interactive-lesson-prompt-dot" aria-hidden="true" />
        <strong>{prompt}</strong>
      </div>

      <div className="interactive-lesson-grid">
        <div className="interactive-lesson-main">
          <div className="interactive-lesson-stage">{children}</div>

          <div className="interactive-lesson-controls" aria-label="互动控制">
            {controls.previous && (
              <button type="button" onClick={onPrevious} disabled={!onPrevious}>
                <ChevronLeft size={18} />
                上一步
              </button>
            )}
            {controls.next && (
              <button type="button" onClick={onNext} disabled={!onNext}>
                下一步
                <ChevronRight size={18} />
              </button>
            )}
            {controls.autoplay && (
              <button
                type="button"
                className="interactive-lesson-primary"
                onClick={onToggleAutoplay}
                disabled={!onToggleAutoplay}
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                {isPlaying ? "暂停演示" : "自动演示"}
              </button>
            )}
            {controls.reset && (
              <button type="button" onClick={onReset} disabled={!onReset}>
                <RotateCcw size={17} />
                重新开始
              </button>
            )}
          </div>

          {progress && (
            <div className="interactive-lesson-progress" aria-label={progress.label ?? "步骤进度"}>
              <div className="interactive-lesson-progress-meta">
                <span>{progress.label ?? "步骤进度"}</span>
                <strong>
                  {progress.current}/{progress.total}
                </strong>
              </div>
              <div className="interactive-lesson-progress-track" aria-hidden="true">
                <span style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
          )}

          {feedback && (
            <div className="interactive-lesson-feedback" aria-live="polite">
              {feedback}
            </div>
          )}
        </div>

        {code && (
          <aside className="interactive-lesson-code" aria-label="示例代码">
            <div className="interactive-lesson-code-title">代码同步</div>
            <ol>
              {code.split("\n").map((line, index) => {
                const lineNumber = index + 1;
                return (
                  <li className={lineNumber === activeCodeLine ? "active" : ""} key={`${lineNumber}-${line}`}>
                    <code>{line || " "}</code>
                  </li>
                );
              })}
            </ol>
          </aside>
        )}
      </div>
    </section>
  );
}
