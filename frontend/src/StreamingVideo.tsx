import Hls from "hls.js";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * 把 MP4 地址转换成约定好的 HLS 播放列表地址：
 *   /videos/<chapter>/1080p60/Name.mp4
 *     -> /videos/<chapter>/1080p60/Name.hls/index.m3u8
 */
export function toHlsUrl(mp4Url: string): string {
  if (!mp4Url) return mp4Url;
  return mp4Url.replace(/\.mp4$/i, ".hls/index.m3u8");
}

type StreamingVideoProps = Omit<React.VideoHTMLAttributes<HTMLVideoElement>, "src"> & {
  /** 原始 MP4 地址；同时作为 HLS 不可用时的回退源 */
  src?: string;
  /** 是否优先尝试 HLS 分段流（默认 true） */
  preferHls?: boolean;
};

/**
 * 支持「流媒体：分段加载」的视频组件。
 *
 * - 现代浏览器（Chrome / Edge / Firefox）通过 hls.js 拉取 m3u8 + ts 分片，
 *   只按需加载所需片段，分散服务器带宽压力；
 * - Safari 直接使用原生 HLS；
 * - 若 HLS 播放列表不存在或加载失败，自动回退到原始 MP4 直连。
 */
const StreamingVideo = forwardRef<HTMLVideoElement, StreamingVideoProps>(function StreamingVideo(
  { src, preferHls = true, onError, ...rest },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [mode, setMode] = useState<"hls" | "direct" | "none">(src ? "hls" : "none");

  useImperativeHandle(ref, () => videoRef.current as HTMLVideoElement);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) {
      setMode("none");
      return;
    }

    const mp4Url = src;
    const hlsUrl = toHlsUrl(mp4Url);
    let cancelled = false;
    let autoplayAfterAttach = Boolean(video.autoplay);

    const fallbackToDirect = () => {
      if (cancelled) return;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setMode("direct");
      // 回退时用 MP4 直连（服务端仍支持 Range 分段请求）
      video.src = mp4Url;
      video.load();
      if (autoplayAfterAttach) {
        void video.play().catch(() => undefined);
      }
    };

    // 1) 原生 HLS（Safari / iOS）
    if (!preferHls) {
      video.src = mp4Url;
      setMode("direct");
      return;
    }

    // 2) hls.js 支持的浏览器
    if (Hls.isSupported()) {
      const hls = new Hls({
        // 课程视频为一次性 VOD 资源，片段可安全长缓存
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
      });
      hlsRef.current = hls;
      setMode("hls");
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (autoplayAfterAttach) {
          void video.play().catch(() => undefined);
        }
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) {
          return;
        }
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            // 播放列表本身加载失败（如 .hls 目录不存在）-> 直接回退 MP4；仅分片网络抖动时重试加载。
            if (
              data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
              data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT ||
              data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR
            ) {
              fallbackToDirect();
            } else {
              hls.startLoad();
            }
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            hls.recoverMediaError();
            break;
          default:
            // 其他致命错误 -> 回退 MP4
            fallbackToDirect();
            break;
        }
      });
      return () => {
        cancelled = true;
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // 3) 原生支持 application/vnd.apple.mpegurl（如部分 Safari 变体）
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      setMode("hls");
      video.src = hlsUrl;
      video.load();
      return;
    }

    // 4) 完全没有 HLS 能力 -> 直连 MP4
    video.src = mp4Url;
    setMode("direct");
    return () => {
      cancelled = true;
    };
  }, [src, preferHls]);

  return (
    <video
      ref={videoRef}
      {...rest}
      // hls.js / 原生 HLS 模式下不设置 src，由上面 effect 管理
      src={mode === "direct" ? src : undefined}
      onError={(event) => {
        // 把 HLS 模式下的 video 元素错误也交给调用方，便于展示回退提示
        onError?.(event);
      }}
    />
  );
});

export default StreamingVideo;
