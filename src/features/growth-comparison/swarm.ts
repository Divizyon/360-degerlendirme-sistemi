// Dot layout of the people chart: one dot per person at their change, stacked so no two dots overlap. Pure.
export type SwarmDot<T> = { item: T; x: number; y: number };

export type SwarmLayout<T> = {
  dots: SwarmDot<T>[];
  /** Axis range in points, in steps of 0,5; always contains zero. */
  min: number;
  max: number;
  ticks: number[];
  /** Largest vertical distance of a dot centre from the middle line. */
  spread: number;
};

const STEP = 0.5;

export function layoutSwarm<T extends { delta: number }>(
  items: readonly T[],
  { width, padding, radius }: { width: number; padding: number; radius: number },
): SwarmLayout<T> {
  const deltas = items.map((item) => item.delta);
  const min = Math.min(-STEP, Math.floor(Math.min(0, ...deltas) / STEP) * STEP);
  const max = Math.max(STEP, Math.ceil(Math.max(0, ...deltas) / STEP) * STEP);
  const toX = (value: number) => padding + ((value - min) / (max - min)) * (width - 2 * padding);
  const gap = 2 * radius + 2;

  const lanes: number[][] = [];
  const dots = [...items]
    .sort((a, b) => a.delta - b.delta)
    .map((item) => {
      const x = toX(item.delta);
      let lane = 0;
      while (lanes[lane]?.some((other) => Math.abs(other - x) < gap)) lane += 1;
      (lanes[lane] ??= []).push(x);
      // Lanes alternate around the middle: 0, -1, +1, -2, +2 …
      const level = lane % 2 === 1 ? -(lane + 1) / 2 : lane / 2;
      return { item, x, y: level * gap };
    });
  const ticks = Array.from({ length: Math.round((max - min) / STEP) + 1 }, (_, i) => min + i * STEP);
  return { dots, min, max, ticks, spread: Math.max(0, ...dots.map((dot) => Math.abs(dot.y))) };
}
