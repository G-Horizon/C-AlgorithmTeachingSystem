import { RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import StreamingVideo from "./StreamingVideo";

type GuidedInteractiveLabProps = {
  title: string;
  videoUrl?: string;
  previewImage?: string;
  children: ReactNode;
};

export default function GuidedInteractiveLab({
  title,
  videoUrl,
  previewImage,
  children,
}: GuidedInteractiveLabProps) {
  const [showVideo, setShowVideo] = useState(false);

  return (
    <section className="guided-lab" aria-label={title}>
      <header className="guided-lab-head">
        <div>
          <p className="guided-lab-eyebrow">互动课时</p>
          <h3>{title}</h3>
        </div>
      </header>
      {showVideo ? (
        <div className="guided-lab-video">
          <StreamingVideo
            controls
            autoPlay
            muted
            playsInline
            preload="metadata"
            poster={previewImage}
            src={videoUrl}
          />
          <button type="button" className="guided-lab-back" onClick={() => setShowVideo(false)}>
            <RotateCcw size={17} />
            返回互动
          </button>
        </div>
      ) : (
        <div className="guided-lab-body">
          {children}
          {videoUrl && (
            <button type="button" className="guided-lab-replay" onClick={() => setShowVideo(true)}>
              <RotateCcw size={17} />
              再看一遍视频
            </button>
          )}
        </div>
      )}
    </section>
  );
}
