// Small pieces of the comparison screen shared by the server view and the
// client competency table (Efe rev29): the messages, the shown-cell rule, the
// signed difference and the change badge. No hooks, so both sides can use them.
import { ArrowDown, ArrowUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { PERIOD_STATUS_META } from "@/lib/status-labels";

import { formatScore, type Relation } from "./calculate-results";
import {
  CHANGE_LABELS,
  changeDirection,
  COMPARISON_REASONS,
  formatDifference,
  type MyComparisonCell,
} from "./compare-my-periods";

export const COMPARISON_PATH = "/sonuclarim/karsilastir";
export const RELATION_PARAM = "iliski";

export type HiddenParam = { name: string; value: string | null };

/** Relation chips over the competency table: the chosen relation and the page's other choices. */
export type RelationFilter = { selected: Relation | null; keep: readonly HiddenParam[] };

/** Carries the other choices of the page in a GET form; empty values are left out. */
export function HiddenParams({ params }: { params: readonly HiddenParam[] }) {
  return params.map((param) =>
    param.value ? (
      <input key={param.name} type="hidden" name={param.name} value={param.value} />
    ) : null,
  );
}

export const COMPARISON_MESSAGES = {
  notEnoughPeriods: "Karşılaştırma için en az iki yayımlanmış dönem gerekir.",
  samePeriod: "Karşılaştırmak için iki farklı dönem seçin.",
  noCommonCompetency:
    "Bu iki dönemde iki tarafta da puanı olan yetkinlik yok; yetkinlik farkı hesaplanmadı.",
  notComparable: "Karşılaştırılamaz",
  overallHidden: "Yeterli akran yanıtı olmadığı için gösterilmiyor",
  overallNotComputed: "Puan oluşmadı",
  overallNotLoaded: "Puan yüklenemedi",
} as const;

export function isShown(cell: MyComparisonCell): boolean {
  return (
    cell.first !== null ||
    cell.second !== null ||
    cell.reason === COMPARISON_REASONS.insufficientResponses
  );
}

export function formatOptionalScore(score: number | null): string {
  return score === null ? "—" : formatScore(score);
}

/** "+0,4" with an up arrow, "−0,3" with a down arrow; colour only supports the sign. */
export function SignedDifference({ difference }: { difference: number }) {
  const direction = changeDirection(difference);
  const text = formatDifference(difference);
  if (direction === "increase") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-success-fg)] tabular-nums">
        <ArrowUp className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  if (direction === "decrease") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-error-fg)] tabular-nums">
        <ArrowDown className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  return <span className="font-semibold tabular-nums">{text}</span>;
}

/**
 * Artış (success) · Azalış (error) · Değişmedi (neutral), the same rule in the
 * cards, the type chart and the table (AC4, Kararlar 5). With no difference:
 * "Karşılaştırılamaz" and, if asked, the reason next to it (AC5).
 */
export function ChangeBadge({
  cell,
  withReason = false,
}: {
  cell: Pick<MyComparisonCell, "difference" | "reason">;
  withReason?: boolean;
}) {
  if (cell.difference === null) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {/* Muted gray, like "Kapandı", so it is not read as "Değişmedi" (neutral). */}
        <Badge variant="neutral" className={PERIOD_STATUS_META.closed.className}>
          {COMPARISON_MESSAGES.notComparable}
        </Badge>
        {withReason && cell.reason && (
          <span className="text-sm text-[var(--text-secondary)]">{cell.reason}</span>
        )}
      </span>
    );
  }
  const direction = changeDirection(cell.difference);
  const variant = direction === "increase" ? "success" : direction === "decrease" ? "error" : "neutral";
  return <Badge variant={variant}>{CHANGE_LABELS[direction]}</Badge>;
}
