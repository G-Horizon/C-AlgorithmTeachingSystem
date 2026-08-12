import { Graphics, Text, type Application, type Ticker } from "pixi.js";

// 与课程视频同一套语义色(theme.py 十六进制转 0x)
export const COLOR_DEFAULT = 0x38bdf8;
export const COLOR_DEFAULT_STROKE = 0xbae6fd;
export const COLOR_COMPARE = 0xeab308;
export const COLOR_COMPARE_STROKE = 0xfde68a;
export const COLOR_SWAP = 0xf97316;
export const COLOR_SWAP_STROKE = 0xfdba74;
export const COLOR_SORTED = 0x16a34a;
export const COLOR_SORTED_STROKE = 0xbbf7d0;
export const COLOR_HINT = 0xf97316;
export const COLOR_GLOW = 0xffffff;
export const COLOR_GLOW_LIGHT = 0x1d4ed8;
export const COLOR_VISITED = 0x16a34a;
export const COLOR_VISITED_STROKE = 0xbbf7d0;
export const COLOR_IN_QUEUE = 0x38bdf8;
export const COLOR_SOURCE = 0xeab308;
export const COLOR_SOURCE_STROKE = 0xfde68a;

export type LabelStyle = {
  fontFamily: string;
  fontSize: number;
  fontWeight: "bold";
  fill: number;
};

export function makeLabel(text: string, fontSize = 24, fill = 0xffffff): Text {
  return new Text(text, {
    fontFamily: "Microsoft YaHei",
    fontSize,
    fontWeight: "bold",
    fill,
  });
}

export type Tween = {
  view: { x: number; y: number; setPosition: (x: number, y: number) => void };
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
  elapsed: number;
  duration: number;
};

/**
 * 移动 tween:缓动曲线、ticker 驱动、结束后自清理。
 * 蒸馏自 InteractiveBubbleSortV2.tsx:414-434。
 */
export function runTweens(app: Application, tweens: Tween[]) {
  if (tweens.length === 0) return;
  const tickerFn = (ticker: Ticker) => {
    const dt = ticker.deltaMS;
    let done = true;
    for (const tween of tweens) {
      tween.elapsed += dt;
      const progress = Math.min(1, tween.elapsed / tween.duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      tween.view.setPosition(
        tween.fromX + (tween.toX - tween.fromX) * eased,
        tween.fromY + (tween.toY - tween.fromY) * eased,
      );
      if (progress < 1) done = false;
    }
    if (done) {
      tweens.length = 0;
      app.ticker.remove(tickerFn);
    }
  };
  app.ticker.add(tickerFn);
}

/**
 * 呼吸光晕:围绕目标区域描边,透明度正弦起伏,提示"这个能动"。
 * 蒸馏自 InteractiveBubbleSortV2.tsx:371-373。
 */
export function drawGlow(
  glow: Graphics,
  rects: Array<{ x: number; y: number; width: number; height: number }>,
  strokeColor: number,
  pad = 5,
  radius = 16,
  fixedAlpha?: number,
) {
  glow.clear();
  if (rects.length === 0) return;
  const now = Date.now() / 240;
  const alpha = fixedAlpha ?? 0.3 + 0.22 * Math.sin(now * 2.6);
  for (const rect of rects) {
    glow.roundRect(rect.x - pad, rect.y - pad, rect.width + pad * 2, rect.height + pad * 2, radius);
  }
  glow.stroke({ color: strokeColor, width: 3, alpha });
}

/**
 * 完成庆祝:所有对象上下轻轻弹跳约 1.5 秒后归位。
 * 蒸馏自 InteractiveBubbleSortV2.tsx:436-464。
 */
export function playBounce(
  app: Application,
  items: Array<{ id: string; y: number; setPosition: (x: number, y: number) => void; x: number }>,
) {
  const originals = new Map<string, number>();
  items.forEach((item) => originals.set(item.id, item.y));
  const startTime = Date.now();
  const bounceFn = () => {
    const elapsed = Date.now() - startTime;
    if (elapsed > 1500) {
      app.ticker.remove(bounceFn);
      items.forEach((item) => {
        const origin = originals.get(item.id);
        if (origin !== undefined) item.setPosition(item.x, origin);
      });
      return;
    }
    let itemIndex = 0;
    items.forEach((item) => {
      const origin = originals.get(item.id);
      if (origin === undefined) return;
      const offset = Math.abs(Math.sin(elapsed / 90 + itemIndex * 0.7)) * 14;
      item.setPosition(item.x, origin - offset);
      itemIndex += 1;
    });
  };
  app.ticker.add(bounceFn);
}
