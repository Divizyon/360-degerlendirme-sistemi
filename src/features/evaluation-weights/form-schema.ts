import { z } from "zod";

import {
  EVALUATION_TYPES,
  evaluationWeightsSchema,
  type EvaluationType,
  type EvaluationWeightsInput,
} from "./schemas";
import { isInventoryType } from "./inventory-sources";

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
  /** Inventory types: chosen inventory period id, "" when none (karar #94). Other types: always "". */
  sourcePeriodId: string;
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
      .map((row) =>
        isInventoryType(row.evaluationType)
          ? { evaluationType: row.evaluationType, weight: parsePercent(row.weight), sourcePeriodId: row.sourcePeriodId || null }
          : { evaluationType: row.evaluationType, weight: parsePercent(row.weight) },
      ),
  };
}

/** One row for each of the six types (karar #91), filled from saved weights; others start unchecked. */
export function toFormValues(saved: EvaluationWeightsInput["weights"] = []): WeightFormValues {
  const byType = new Map(saved.map((item) => [item.evaluationType, item]));
  return {
    rows: EVALUATION_TYPES.map((evaluationType) => {
      const item = byType.get(evaluationType);
      return {
        evaluationType,
        included: item !== undefined,
        weight: item === undefined ? "" : String(item.weight).replace(".", ","),
        sourcePeriodId: item?.sourcePeriodId ?? "",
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
        sourcePeriodId: z.string(),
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
        // A type problem is shown on its checkbox, a source problem on its select, a bad percent on its field.
        const target = rowField === "evaluationType" ? "included" : rowField === "sourcePeriodId" ? "sourcePeriodId" : "weight";
        ctx.addIssue({ code: "custom", message: issue.message, path: ["rows", rowIndexes[position], target] });
      } else {
        // Whole-list rules: at least one type, total of 100 %.
        ctx.addIssue({ code: "custom", message: issue.message, path: ["rows"] });
      }
    }
  });
