// Dot layout of the people chart: one dot per person at their change, stacked so no two dots overlap. Pure.
export type SwarmDot<T> = { item: T; x: number; y: number };

export type SwarmLayout<T> = {
  dots: SwarmDot<T>[];
  /** Axis range in points, in steps of 0,5; always contains zero. */
  min: number;
  max: number;
  ticks: number[];
  /** Dot radius used: smaller than asked for when many people share the same change. */
  radius: number;
  /** Largest vertical distance of a dot centre from the middle line. */
  spread: number;
};

const STEP = 0.5;
const MIN_RADIUS = 5;

type SwarmSize = {
  width: number;
  padding: number;
  radius: number;
  /** The chart never grows taller than this around the middle line. */
  maxSpread: number;
};

export function layoutSwarm<T extends { delta: number }>(items: readonly T[], size: SwarmSize): SwarmLayout<T> {
  const layout = placeDots(items, size);
  if (layout.spread <= size.maxSpread) return layout;
  if (size.radius > MIN_RADIUS) return layoutSwarm(items, { ...size, radius: size.radius - 1 });
  // Still too tall: the stack is cut there and the rest stand right beside it, as a cluster.
  return placeDots(items, size, 2 * Math.floor(size.maxSpread / dotGap(size.radius)) + 1);
}

const dotGap = (radius: number) => 2 * radius + 2;
/** 0, -1, +1, -2, +2 … */
const alternate = (index: number) => (index % 2 === 1 ? -(index + 1) / 2 : index / 2);

function placeDots<T extends { delta: number }>(
  items: readonly T[],
  { width, padding, radius }: SwarmSize,
  maxLanes = Infinity,
): SwarmLayout<T> {
  const deltas = items.map((item) => item.delta);
  const min = Math.min(-STEP, Math.floor(Math.min(0, ...deltas) / STEP) * STEP);
  const max = Math.max(STEP, Math.ceil(Math.max(0, ...deltas) / STEP) * STEP);
  const toX = (value: number) => padding + ((value - min) / (max - min)) * (width - 2 * padding);
  const gap = dotGap(radius);

  const lanes: number[][] = [];
  const isFree = (lane: number, x: number) => !lanes[lane]?.some((other) => Math.abs(other - x) < gap);
  const dots = [...items]
    .sort((a, b) => a.delta - b.delta)
    .map((item) => {
      for (let column = 0; ; column += 1) {
        const x = toX(item.delta) + alternate(column) * gap;
        let lane = 0;
        while (lane < maxLanes && !isFree(lane, x)) lane += 1;
        if (lane < maxLanes) {
          (lanes[lane] ??= []).push(x);
          return { item, x, y: alternate(lane) * gap };
        }
      }
    });
  const ticks = Array.from({ length: Math.round((max - min) / STEP) + 1 }, (_, i) => min + i * STEP);
  return { dots, min, max, ticks, radius, spread: Math.max(0, ...dots.map((dot) => Math.abs(dot.y))) };
}
