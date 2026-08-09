import { Hand, PlayCircle, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import SequenceInteractiveTemplate from "./SequenceInteractiveTemplate";
import { createBubbleSortSpec } from "./bubbleSortSpec";
import StreamingVideo from "./StreamingVideo";
import {
  BUBBLE_SORT_DEMO_VALUES,
  BUBBLE_SORT_VIDEO_URL,
} from "./bubbleSortShared";

type GuidedPhase = "video" | "handoff" | "interactive";

type BubbleSortGuidedExperienceProps = {
  videoUrl?: string;
  previewImage?: string;
  onComplete?: () => void;
};

const HANDOFF_DURATION_MS = 1300;

export default function BubbleSortGuidedExperience({
  videoUrl = BUBBLE_SORT_VIDEO_URL,
  previewImage,
  onComplete,
}: BubbleSortGuidedExperienceProps) {
  const [phase, setPhase] = useState<GuidedPhase>("video");
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const handoffTimerRef = useRef<number | null>(null);
  const interactionSpec = useMemo(
    () => createBubbleSortSpec(BUBBLE_SORT_DEMO_VALUES),
    [],
  );

  const clearHandoffTimer = () => {
    if (handoffTimerRef.current !== null) {
      window.clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
  };

  const beginHandoff = () => {
    clearHandoffTimer();
    setPhase("handoff");
    handoffTimerRef.current = window.setTimeout(() => {
      setPhase("interactive");
      handoffTimerRef.current = null;
    }, HANDOFF_DURATION_MS);
  };

  const skipToInteractive = () => {
    videoRef.current?.pause();
    beginHandoff();
  };

  const restartVideo = () => {
    clearHandoffTimer();
    setVideoError(false);
    setPhase("video");
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      void video.play().catch(() => undefined);
    }
  };

  useEffect(() => () => clearHandoffTimer(), []);

  return (
    <section
      className={`bubble-guided-experience bubble-guided-phase-${phase}`}
      aria-label="冒泡排序视频演示与互动复现"
    >
      <header className="bubble-guided-head">
        <div>
          <p className="bubble-guided-eyebrow">先看一遍，再亲手复现</p>
          <h3>视频演示 → 互动操作</h3>
          <p>同一组数字、同一套颜色，视频结束后轮到你来完成排序。</p>
        </div>
        <div className="bubble-guided-actions-wrap">
          <div className="bubble-guided-flow" aria-label="学习流程">
            <span className={phase === "video" ? "active" : "done"}>
              1 看演示
            </span>
            <span className={phase === "handoff" ? "active" : phase === "interactive" ? "done" : ""}>
              2 交接
            </span>
            <span className={phase === "interactive" ? "active" : ""}>3 你来做</span>
          </div>
          {phase === "video" && (
            <div className="bubble-guided-video-actions">
              <button type="button" className="bubble-guided-primary" onClick={skipToInteractive}>
                <SkipForward size={18} />
                跳过演示，开始互动
              </button>
              <button type="button" onClick={restartVideo}>
                <RotateCcw size={17} />
                从头播放
              </button>
            </div>
          )}
        </div>
      </header>

      {phase !== "interactive" ? (
        <div className="bubble-guided-video-shell">
          <StreamingVideo
            ref={videoRef}
            autoPlay
            controls
            muted
            playsInline
            preload="metadata"
            poster={previewImage}
            src={videoUrl}
            onEnded={beginHandoff}
            onError={() => setVideoError(true)}
          />
          {videoError && phase === "video" && (
            <div className="bubble-guided-video-error" role="alert">
              视频暂时无法播放，可以直接进入互动操作。
            </div>
          )}
          {phase === "handoff" && (
            <div className="bubble-guided-handoff" role="status" aria-live="polite">
              <div className="bubble-guided-handoff-card">
                <Hand size={30} />
                <strong>看完一遍，现在轮到你！</strong>
                <span>同一组数字正在回到起点，准备亲手做一遍。</span>
                <div className="bubble-guided-handoff-array" aria-label="回到起点的数字 5、1、4、2、8">
                  {BUBBLE_SORT_DEMO_VALUES.map((value) => (
                    <span key={value}>{value}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bubble-guided-interactive-shell">
          <div className="bubble-guided-interactive-intro" role="status">
            <PlayCircle size={18} />
            <span>现在由你接手：先判断相邻两个数，再把需要右移的大数拖过去。</span>
          </div>
          <SequenceInteractiveTemplate spec={interactionSpec} onComplete={onComplete} />
          <button type="button" className="bubble-guided-replay" onClick={restartVideo}>
            <RotateCcw size={17} />
            再看一遍视频
          </button>
        </div>
      )}
    </section>
  );
}
