// "Sizin gözünüzden, çevrenizin gözünden" bölümünün haritası ve çubukları için ortak ad, renk ve puan yazımı.
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore, type Relation } from "./calculate-results";
import type { CompetencyChartRow } from "./my-competency-chart-data";
import type { SelfGapLabel } from "./self-gap";

export type PerspectiveRow = CompetencyChartRow & { selfGapLabel: SelfGapLabel | null };

export const PERSPECTIVE_LABELS: Record<Relation, string> = {
  self: "Siz",
  teammate: "Akran",
  mentor: "Mentor",
  program_team: "Program yürütücüsü",
};

/** Renkler design-rules §7'de ilişkiye göre sabittir. */
export const RELATION_COLOR: Record<Relation, string> = {
  self: "var(--chart-self)",
  teammate: "var(--chart-peer)",
  mentor: "var(--chart-mentor)",
  program_team: "var(--chart-lead)",
};

/** Puan; yoksa nedeni. Gizli puan satırda zaten null'dur. */
export function PerspectiveScore({ row, relation }: { row: CompetencyChartRow; relation: Relation }) {
  const score = row.scores[relation];
  if (score !== null) return formatScore(score);
  if (row.statuses[relation] === "insufficient_responses") {
    return <span className="text-sm font-normal">{SYSTEM_MESSAGES.insufficientResponses}</span>;
  }
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{SYSTEM_MESSAGES.noEvaluation}</span>
    </>
  );
}
