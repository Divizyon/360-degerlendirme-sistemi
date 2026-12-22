// Colours of the two sides, from globals.css tokens only. They mean "first" and "second" choice, not an
// evaluator type, so the fixed source colours of design-rules §7 are not used. The amber is darkened to
// stay readable (3:1) on both the light and the dark card; every mark also has a label or a legend.
export const SIDE_COLORS = {
  first: "color-mix(in srgb, var(--accent-default) 75%, black)",
  second: "var(--type-progress)",
} as const;

/** Position on the 0–5 score axis; the axis is never cropped (design-rules §7). */
export function scorePercent(score: number): number {
  return Math.min(100, Math.max(0, (score / 5) * 100));
}
export const SCORE_TICKS = [0, 1, 2, 3, 4, 5] as const;
