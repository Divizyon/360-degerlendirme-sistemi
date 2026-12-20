import type * as React from "react";
import { cn } from "cn";

/** Accent intensity for a 1–5 score (color-mix percent): 1 → 12, 5 → 80, linear. Empty → 0. */
export function heatMixPercent(score: number | null, min = 1, max = 5): number {
  if (score === null || !Number.isFinite(score)) return 0;
  const clamped = Math.min(max, Math.max(min, score));
  return Math.round(12 + ((clamped - min) / (max - min)) * 68);
}

/** Background for a heat-coloured score (prototype `heatC`), built only from tokens. */
export function heatStyle(score: number): { background: string } {
  return { background: `color-mix(in oklab, var(--accent-default) ${heatMixPercent(score)}%, var(--bg-surface))` };
}

export const HEAT_CHIP_CLASS =
  "inline-block rounded-md px-2 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]";

/** Heat-coloured score chip. Without a score it shows `empty` (never 0). */
export function HeatCell({
  score,
  text,
  empty,
  className,
}: {
  score: number | null;
  /** Formatted score, e.g. "3,8". */
  text: string;
  empty: React.ReactNode;
  className?: string;
}) {
  if (score === null) return <span className="text-[var(--text-secondary)]">{empty}</span>;
  return (
    <span className={cn(HEAT_CHIP_CLASS, className)} style={heatStyle(score)}>
      {text}
    </span>
  );
}
