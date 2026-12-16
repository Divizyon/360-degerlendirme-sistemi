"use server";

// Scoring Server Action (US 1.2.3, T1.2.3-01). Kept thin: the rules are in save-scoring.ts.
import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { saveScoring } from "./save-scoring";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

const questionRowsSchema = z.array(
  z.object({
    id: z.string(),
    question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
    weight: z.coerce.number(),
    question_options: z.array(z.object({ id: z.string(), score: z.number().nullable() })),
  }),
);

export async function saveScoringAction(periodId: string, input: unknown): Promise<ActionResult> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  const result = await saveScoring(periodId, input, {
    getUserId: session.getUserId,
    async canEditScoring() {
      const client = await supabase();
      for (const resource of ["period_questions", "question_options"] as const) {
        if (!(await requirePermission(resource, "update", { supabase: client })).ok) {
          return false;
        }
      }
      return true;
    },

    async getScoring(id) {
      const db = await deg360();
      const [period, questions] = await Promise.all([
        db.from("periods").select("status").eq("id", id).maybeSingle(),
        db
          .from("period_questions")
          .select("id, question_type, weight, question_options!question_options_period_question_id_fkey(id, score)")
          .eq("period_id", id),
      ]);
      const periodRow = check(period);
      if (!periodRow) return null;
      return {
        periodStatus: periodRow.status,
        questions: questionRowsSchema.parse(check(questions)).map((row) => ({
          id: row.id,
          questionType: row.question_type,
          weight: row.weight,
          options: row.question_options,
        })),
      };
    },

    // Rows with the same value are written in one request, so a whole period takes a
    // few requests. Only the score (or weight) column; label, position and routing stay.
    async saveOptionScores(rows) {
      const db = await deg360();
      for (const [score, ids] of groupIds(rows, (row) => row.score)) {
        const updated = check(await db.from("question_options").update({ score }).in("id", ids).select("id"));
        assertAllUpdated(updated, ids);
      }
    },

    async saveWeights(rows) {
      const db = await deg360();
      for (const [weight, ids] of groupIds(rows, (row) => row.weight)) {
        const updated = check(await db.from("period_questions").update({ weight }).in("id", ids).select("id"));
        assertAllUpdated(updated, ids);
      }
    },

    logError: logTo("saveScoringAction"),
  });

  if (result.ok) revalidatePath(`/donemler/${periodId}/puanlama`);
  return result;
}

function groupIds<Row extends { id: string }, Value>(
  rows: readonly Row[],
  valueOf: (row: Row) => Value,
): Map<Value, string[]> {
  const groups = new Map<Value, string[]>();
  for (const row of rows) {
    const value = valueOf(row);
    groups.set(value, [...(groups.get(value) ?? []), row.id]);
  }
  return groups;
}

/** A row deleted in the meantime is skipped without an error; do not report that as saved. */
function assertAllUpdated(updated: readonly unknown[] | null, ids: readonly string[]): void {
  if ((updated?.length ?? 0) !== ids.length) {
    throw new Error(`Scoring: ${updated?.length ?? 0} of ${ids.length} rows updated`);
  }
}
