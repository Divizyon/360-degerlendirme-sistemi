// Tür puanları that do not come from this period's answers (Efe rev25b, karar #91):
// - technical: deg360.participant_technical_areas.technical_score (program team enters it per period);
// - baseline_inventory / end_inventory: the participant's overall score (participant_type_scores,
//   evaluation_type null) in an inventory period (deg360.periods.source = the inventory kind).
// Pure: no database. compute-results.ts reads the rows through its deps and passes them here.
import { z } from "zod";

import type { EvaluationType } from "./build-period-results";

export const EXTERNAL_EVALUATION_TYPES = ["technical", "baseline_inventory", "end_inventory"] as const satisfies readonly EvaluationType[];
export type ExternalEvaluationType = (typeof EXTERNAL_EVALUATION_TYPES)[number];
export type InventoryKind = Exclude<ExternalEvaluationType, "technical">;

export function isExternalEvaluationType(type: string): type is ExternalEvaluationType {
  return (EXTERNAL_EVALUATION_TYPES as readonly string[]).includes(type);
}

/** One participant's score of a non-answer type; written to participant_type_scores with its source period. */
export type ExternalTypeScore = {
  participantId: string;
  type: ExternalEvaluationType;
  score: number;
  /** Inventory period the score came from; null for the technical score (same period). */
  sourcePeriodId: string | null;
};

const MIN_SCORE = 1;
const MAX_SCORE = 5;

/** Only a 1–5 score counts; anything else is treated as missing (never as 0). */
function validScore(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= MIN_SCORE && value <= MAX_SCORE;
}

export const technicalScoreRowsSchema = z.array(
  z.object({ participant_id: z.string(), technical_score: z.coerce.number().nullable() }),
);

export function technicalScores(rows: z.infer<typeof technicalScoreRowsSchema>): ExternalTypeScore[] {
  return rows.flatMap((row) =>
    validScore(row.technical_score)
      ? [{ participantId: row.participant_id, type: "technical" as const, score: row.technical_score, sourcePeriodId: null }]
      : [],
  );
}

export const inventoryScoreRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    /** The inventory period. */
    period_id: z.string(),
    score: z.coerce.number().nullable(),
    iteration_id: z.number().nullable(),
    ends_at: z.string().nullable(),
  }),
);

/**
 * Which inventory period gives a participant's score: one of the same iteration as the scored
 * period if there is one, otherwise any; among those the one that ended last (as the participant's
 * progress page, pickBaselinePeriodId); ties by period id so the result never depends on row order.
 */
export function inventoryScores(
  kind: InventoryKind,
  rows: z.infer<typeof inventoryScoreRowsSchema>,
  iterationId: number | null,
): ExternalTypeScore[] {
  const byParticipant = new Map<string, z.infer<typeof inventoryScoreRowsSchema>>();
  for (const row of rows) {
    if (!validScore(row.score)) continue;
    byParticipant.set(row.participant_id, [...(byParticipant.get(row.participant_id) ?? []), row]);
  }

  return [...byParticipant.entries()].map(([participantId, candidates]) => {
    const sameIteration = iterationId === null ? [] : candidates.filter((row) => row.iteration_id === iterationId);
    const pool = sameIteration.length > 0 ? sameIteration : candidates;
    const [chosen] = pool.toSorted(
      (a, b) => (b.ends_at ?? "").localeCompare(a.ends_at ?? "") || a.period_id.localeCompare(b.period_id),
    );
    return { participantId, type: kind, score: chosen.score as number, sourcePeriodId: chosen.period_id };
  });
}
