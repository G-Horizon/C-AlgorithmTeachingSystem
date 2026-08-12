import { Application } from "pixi.js";
import { useEffect, useRef, useState } from "react";

export type StageSize = { width: number; height: number };

/**
 * PixiJS Application 生命周期 hook:init / resize / ResizeObserver / 明暗背景 / cleanup。
 * 蒸馏自 InteractiveBubbleSortV2.tsx:536-596。
 */
export function usePixiStage() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 0, height: 0 });
  const [stageReady, setStageReady] = useState(false);

  useEffect(() => {
    const host = canvasMountRef.current;
    if (!host) return;

    const app = new Application();
    appRef.current = app;
    let disposed = false;
    let initialized = false;

    const resize = () => {
      if (!initialized) return;
      const rect = host.getBoundingClientRect();
      const width = Math.max(300, rect.width);
      const height = Math.max(240, rect.height);
      app.renderer.resize(width, height);
      setStageSize({ width, height });
    };

    let resizeObserver: ResizeObserver | null = null;

    const init = async () => {
      await app.init({
        backgroundColor: 0x0f172a,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, window.devicePixelRatio || 1),
      });
      if (disposed) {
        app.destroy();
        return;
      }
      if (!initialized) {
        host.appendChild(app.canvas);
        initialized = true;
        resize();
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        setStageReady(true);
      }
    };

    void init();
    window.addEventListener("resize", resize);

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      if (initialized) {
        if (app.canvas.parentNode === host) {
          host.removeChild(app.canvas);
        }
        app.destroy();
      }
      appRef.current = null;
      setStageReady(false);
    };
  }, []);

  return { canvasMountRef, appRef, stageSize, stageReady };
}
