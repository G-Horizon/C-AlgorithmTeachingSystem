/** 可复现的伪随机数据生成器(seed 固定则结果固定)。 */

export type SeededRandom = () => number;

/** mulberry32:轻量、可复现、分布均匀。 */
export function createSeededRandom(seed: number): SeededRandom {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type GenerateBarsOptions = {
  count?: number;
  min?: number;
  max?: number;
  dedupe?: boolean;
  seed?: number;
};

/** 生成一组柱体数值(如排序演示)。 */
export function generateBars({
  count = 5,
  min = 10,
  max = 98,
  dedupe = true,
  seed,
}: GenerateBarsOptions = {}): number[] {
  const random = createSeededRandom(seed ?? Math.floor(Math.random() * 2 ** 31));
  const values: number[] = [];
  const seen = new Set<number>();
  while (values.length < count) {
    const value = min + Math.floor(random() * (max - min + 1));
    if (dedupe && seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }
  return values;
}

export type GenerateIntervalsOptions = {
  count?: number;
  maxTime?: number;
  seed?: number;
};

/** 生成一组时间轴区间(贪心活动选择等)。 */
export function generateIntervals({
  count = 6,
  maxTime = 12,
  seed,
}: GenerateIntervalsOptions = {}): Array<{ id: string; start: number; end: number }> {
  const random = createSeededRandom(seed ?? Math.floor(Math.random() * 2 ** 31));
  const intervals: Array<{ id: string; start: number; end: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(random() * maxTime);
    const end = Math.min(maxTime, start + 1 + Math.floor(random() * (maxTime - start)));
    intervals.push({ id: `interval-${i}`, start, end });
  }
  return intervals;
}
