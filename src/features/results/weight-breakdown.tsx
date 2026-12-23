// REV23 – reusable "what makes up the overall score" list: per counted type its
// weight (thin bar) and score, then the types that do not count, dimmed.
// Display only; the rule is in calculate-overall-score.ts. Tokens only, so it
// follows the light and dark themes.
import { cn } from "cn";
import { Lock } from "lucide-react";

import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";

import { formatScore } from "./calculate-results";
import { formatWeight, type WeightBreakdown as WeightBreakdownValue } from "./weight-breakdown-rows";

export const WEIGHT_BREAKDOWN_TEXT = {
  title: "Genel puanı oluşturan türler",
  formula: "Türlerin ağırlıklı ortalaması",
  excluded: "Genel puana katılmaz",
  hidden: "gösterilmiyor",
  missing: "puan yok",
  peerHiddenNote:
    "Akran puanı gösterilemediği için genel puan da gösterilmiyor. Ağırlıklar başka türlere dağıtılmaz.",
  missingNote: "Ağırlığı olan bir türde puan olmadığı için genel puan hesaplanamadı.",
} as const;

/**
 * Bar colour of an evaluation type (UI/UX review, 23 Ara: all were amber). Öz / Akran / Mentor have the fixed
 * evaluator colours of chart-colors.ts (design-rules §7); the technical evaluation its type colour; other types
 * the single-series colour.
 */
export function typeColor(type: string): string {
  if (type === "self" || type === "teammate" || type === "mentor")
    return RATER_COLORS[type];
  if (type === "technical") return "var(--type-technical)";
  return "var(--chart-single)";
}

export function WeightBreakdown({
  breakdown,
  headingId = "weight-breakdown-heading",
  className,
}: {
  breakdown: WeightBreakdownValue;
  headingId?: string;
  className?: string;
}) {
  return (
    <div data-slot="weight-breakdown" className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={headingId} className="text-sm font-semibold">
          {WEIGHT_BREAKDOWN_TEXT.title}
        </h3>
        <p className="text-xs text-[var(--text-secondary)]">{WEIGHT_BREAKDOWN_TEXT.formula}</p>
      </div>

      <ul aria-labelledby={headingId} className="flex flex-col gap-2.5">
        {breakdown.rows.map((row) =>
          row.kind === "included" ? (
            <li key={row.type} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold">{row.label}</span>
                <span className="tabular-nums">
                  <b>{formatWeight(row.weight)}</b>
                  <span className="text-[var(--text-secondary)]"> · </span>
                  {row.score.status === "scored" ? (
                    <b>{formatScore(row.score.value)}</b>
                  ) : row.score.status === "hidden" ? (
                    <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                      <Lock className="size-3.5" aria-hidden="true" />
                      {WEIGHT_BREAKDOWN_TEXT.hidden}
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">{WEIGHT_BREAKDOWN_TEXT.missing}</span>
                  )}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]" aria-hidden="true">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, row.weight))}%`, background: typeColor(row.type) }}
                />
              </div>
            </li>
          ) : (
            <li
              key={row.type}
              data-excluded=""
              className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-[var(--text-secondary)] opacity-75"
            >
              <span>{row.label}</span>
              <span className="tabular-nums">
                {row.score === null ? null : <>{formatScore(row.score)} · </>}
                {WEIGHT_BREAKDOWN_TEXT.excluded}
              </span>
            </li>
          ),
        )}
      </ul>

      {breakdown.peerHidden ? (
        <p className="text-xs text-[var(--text-secondary)]">{WEIGHT_BREAKDOWN_TEXT.peerHiddenNote}</p>
      ) : breakdown.hasMissing ? (
        <p className="text-xs text-[var(--text-secondary)]">{WEIGHT_BREAKDOWN_TEXT.missingNote}</p>
      ) : null}
    </div>
  );
}
