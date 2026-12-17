import { z } from "zod";

import {
  EVALUATION_TYPES,
  evaluationWeightsSchema,
  type EvaluationType,
  type EvaluationWeightsInput,
  isInventoryType,
} from "./schemas";

// Form shape for the weights screen (US 1.2.3, T1.2.3-02): one row per
// evaluation type, a checkbox to include it (AC3) and a percent field (AC4).
// The rules are not written twice: the rows are turned into the server's
// { weights } input and checked with evaluationWeightsSchema, then each
// problem is put back on the row it belongs to.

export type WeightFormRow = {
  evaluationType: EvaluationType;
  included: boolean;
  /** As typed: "40", "33,3" or "". */
  weight: string;
};

export type WeightFormValues = { rows: WeightFormRow[] };

/** "33,3" → 33.3; empty or not a number → NaN, which the schema rejects with a Turkish message. */
export function parsePercent(text: string): number {
  const normalized = text.trim().replace(",", ".");
  return normalized === "" ? Number.NaN : Number(normalized);
}

/** Only the included rows, in the shape the server schema and the Server Action take. */
export function toWeightsInput(rows: readonly WeightFormRow[]): EvaluationWeightsInput {
  return {
    weights: rows
      .filter((row) => row.included)
      .map((row) => ({ evaluationType: row.evaluationType, weight: parsePercent(row.weight) })),
  };
}

/**
 * One row per type, filled from saved weights (types without a weight start unchecked).
 * Inventories are not offered; one with an old saved weight is listed so it can be removed.
 */
export function toFormValues(saved: EvaluationWeightsInput["weights"] = []): WeightFormValues {
  const byType = new Map(saved.map((item) => [item.evaluationType, item.weight]));
  return {
    rows: EVALUATION_TYPES.filter((type) => !isInventoryType(type) || byType.has(type)).map((evaluationType) => {
      const weight = byType.get(evaluationType);
      return {
        evaluationType,
        included: weight !== undefined,
        weight: weight === undefined ? "" : String(weight).replace(".", ","),
      };
    }),
  };
}

export const weightFormSchema = z
  .object({
    rows: z.array(
      z.object({
        evaluationType: z.enum(EVALUATION_TYPES),
        included: z.boolean(),
        weight: z.string(),
      }),
    ),
  })
  .superRefine(({ rows }, ctx) => {
    const result = evaluationWeightsSchema.safeParse(toWeightsInput(rows));
    if (result.success) return;

    // Position in the included list → position in the form.
    const rowIndexes = rows.flatMap((row, index) => (row.included ? [index] : []));
    for (const issue of result.error.issues) {
      const [field, position, rowField] = issue.path;
      if (field === "weights" && typeof position === "number") {
        // A type that cannot be chosen is shown on its checkbox; a bad percent on its field.
        const target = rowField === "evaluationType" ? "included" : "weight";
        ctx.addIssue({ code: "custom", message: issue.message, path: ["rows", rowIndexes[position], target] });
      } else {
        // Whole-list rules: at least one type, total of 100 %.
        ctx.addIssue({ code: "custom", message: issue.message, path: ["rows"] });
      }
    }
  });
