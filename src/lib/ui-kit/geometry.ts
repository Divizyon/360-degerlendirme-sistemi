// Pure SVG geometry for the shared charts (ring, donut, gauge).
// No React here, so the math is unit tested on its own.

/** Clamps a percentage to 0–100; NaN and non-finite values become 0. */
export function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}

/** Radius of a ring drawn inside a `size` box with a stroke of `strokeWidth`. */
export function ringRadius(size: number, strokeWidth: number): number {
  return Math.max(0, (size - strokeWidth) / 2);
}

/**
 * Stroke dash values for a progress ring: the full circle length and how much
 * of it stays hidden (`offset`) for the given percentage.
 */
export function ringDash(percent: number, radius: number): {
  circumference: number;
  offset: number;
} {
  const circumference = 2 * Math.PI * radius;
  return {
    circumference,
    offset: circumference * (1 - clampPercent(percent) / 100),
  };
}

export type DonutSegmentInput = { value: number };

export type DonutArc = {
  /** Visible length of the arc (gap already taken off). */
  length: number;
  /** Where the arc starts along the circle (`stroke-dashoffset` is its negative). */
  start: number;
};

/**
 * Splits a circle of `radius` into arcs proportional to each value.
 * Negative or non-finite values count as 0. With no positive total, every arc
 * has length 0. A small `gap` separates arcs when there is more than one
 * visible segment.
 */
export function donutArcs(
  segments: readonly DonutSegmentInput[],
  radius: number,
  gap = 3,
): DonutArc[] {
  const circumference = 2 * Math.PI * radius;
  const values = segments.map((segment) =>
    Number.isFinite(segment.value) && segment.value > 0 ? segment.value : 0,
  );
  const total = values.reduce((sum, value) => sum + value, 0);
  const visibleCount = values.filter((value) => value > 0).length;
  const appliedGap = visibleCount > 1 ? gap : 0;

  let start = 0;
  return values.map((value) => {
    const full = total > 0 ? (circumference * value) / total : 0;
    const arc = { length: value > 0 ? Math.max(full - appliedGap, 0) : 0, start };
    start += full;
    return arc;
  });
}

/**
 * Where a value sits on a half-circle gauge from `min` to `max`: 0 at the left
 * end, 1 at the right end. Values outside the range are clamped.
 */
export function gaugeFraction(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || max <= min) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** Needle rotation in degrees: -90 points left (min), 90 points right (max). */
export function gaugeNeedleAngle(value: number, min: number, max: number): number {
  return -90 + gaugeFraction(value, min, max) * 180;
}

/** Point on a half-circle gauge (center cx/cy, radius r) for a fraction 0–1. */
export function gaugePoint(
  fraction: number,
  cx: number,
  cy: number,
  r: number,
): { x: number; y: number } {
  const angle = Math.PI * (1 - fraction);
  return { x: cx + Math.cos(angle) * r, y: cy - Math.sin(angle) * r };
}
