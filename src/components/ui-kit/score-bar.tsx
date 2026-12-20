import type * as React from "react";
import { cn } from "cn";

import { clampPercent } from "@/lib/ui-kit/geometry";

type ScoreBarProps = {
  label: React.ReactNode;
  /** 1–5 score; null draws no bar and shows "—". */
  score: number | null;
  max?: number;
  /** CSS colour of the bar; defaults to the accent token. */
  color?: string;
  /** Extra content after the value, e.g. a change badge. */
  trailing?: React.ReactNode;
  className?: string;
};

function formatOne(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

/** Label + thick bar + value (prototype "Yetkinlik bazında" rows). */
export function ScoreBar({ label, score, max = 5, color, trailing, className }: ScoreBarProps) {
  return (
    <div className={cn("flex items-center gap-3.5", className)}>
      <div className="w-36 shrink-0 text-sm font-semibold sm:w-44">{label}</div>
      <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]" aria-hidden="true">
        {score === null ? null : (
          <div
            className="h-full rounded-full"
            style={{ width: `${clampPercent((score / max) * 100)}%`, background: color ?? "var(--accent-default)" }}
          />
        )}
      </div>
      <div className="w-9 shrink-0 text-right font-semibold tabular-nums">
        {score === null ? <span className="text-[var(--text-secondary)]">—</span> : formatOne(score)}
      </div>
      {trailing}
    </div>
  );
}
