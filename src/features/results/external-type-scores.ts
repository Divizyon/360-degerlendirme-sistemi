// Type scores that do not come from this period's answers (Efe rev25b, karar #91, #94, #95):
// - technical: deg360.participant_technical_areas.technical_score (program team enters it per period);
// - baseline_inventory / end_inventory: the average of the participant's section scores
//   (get_inventory_section_progress) in the inventory period the program team chose on the weights
//   page (period_type_weights.source_period_id). No chosen period → no score for that type.
// A weighted type without a score means no overall score (karar #95, no reweighting).
// Pure: no database. compute-results.ts reads the rows through its deps and passes them here.
import { z } from "zod";

import type { EvaluationType } from "./build-period-results";

export const EXTERNAL_EVALUATION_TYPES = ["technical", "baseline_inventory", "end_inventory"] as const satisfies readonly EvaluationType[];
export type ExternalEvaluationType = (typeof EXTERNAL_EVALUATION_TYPES)[number];
export type InventoryKind = Exclude<ExternalEvaluationType, "technical">;

export function isExternalEvaluationType(type: string): type is ExternalEvaluationType {
  return (EXTERNAL_EVALUATION_TYPES as readonly string[]).includes(type);
}

export function isInventoryKind(type: string): type is InventoryKind {
  return type === "baseline_inventory" || type === "end_inventory";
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

export const technicalScoreRowsSchema = z.array(
  z.object({ participant_id: z.string(), technical_score: z.coerce.number().nullable() }),
);

/** Only a 1–5 technical score counts; empty or out of range is missing (never 0). */
export function technicalScores(rows: z.infer<typeof technicalScoreRowsSchema>): ExternalTypeScore[] {
  return rows.flatMap((row) => {
    const score = row.technical_score;
    if (score === null || !Number.isFinite(score) || score < MIN_SCORE || score > MAX_SCORE) return [];
    return [{ participantId: row.participant_id, type: "technical" as const, score, sourcePeriodId: null }];
  });
}

/** period_type_weights rows of the inventory types: which inventory period each one uses. */
export const inventorySourceRowsSchema = z.array(
  z.object({ evaluation_type: z.string(), source_period_id: z.string().nullable() }),
);

/** The chosen inventory period of each weighted inventory type; a type without one is left out. */
export function inventorySources(
  rows: z.infer<typeof inventorySourceRowsSchema>,
): { kind: InventoryKind; sourcePeriodId: string }[] {
  return rows.flatMap((row) =>
    isInventoryKind(row.evaluation_type) && row.source_period_id
      ? [{ kind: row.evaluation_type, sourcePeriodId: row.source_period_id }]
      : [],
  );
}

/** get_inventory_section_progress rows (only the fields used). */
export const inventorySectionRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    baseline_period_id: z.string().nullable(),
    end_period_id: z.string().nullable(),
    baseline_score: z.coerce.number().nullable(),
    end_score: z.coerce.number().nullable(),
  }),
);

/**
 * Inventory score = equal-weight average of the participant's section scores in the chosen period
 * (the same section scores the inventory screens show). Sections without a score are skipped;
 * a participant with no scored section gets no score.
 */
export function inventoryScores(
  kind: InventoryKind,
  sourcePeriodId: string,
  rows: z.infer<typeof inventorySectionRowsSchema>,
): ExternalTypeScore[] {
  const sections = new Map<string, number[]>();
  for (const row of rows) {
    const periodId = kind === "baseline_inventory" ? row.baseline_period_id : row.end_period_id;
    const score = kind === "baseline_inventory" ? row.baseline_score : row.end_score;
    if (periodId !== sourcePeriodId || score === null || !Number.isFinite(score)) continue;
    sections.set(row.participant_id, [...(sections.get(row.participant_id) ?? []), score]);
  }
  return [...sections.entries()].map(([participantId, scores]) => ({
    participantId,
    type: kind,
    score: scores.reduce((sum, value) => sum + value, 0) / scores.length,
    sourcePeriodId,
  }));
}
