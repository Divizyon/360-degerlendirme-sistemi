"use server";

// Scoring Server Action (US 1.2.3, T1.2.3-01). Kept thin: the rules are in save-scoring.ts.
import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { saveScoring } from "./save-scoring";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

// The joined period is one row; the client's types may show it as a list.
const statusSchema = z.object({ status: z.string() });
const questionRowSchema = z.object({
  period_id: z.string(),
  question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
  periods: z.union([statusSchema, z.array(statusSchema).length(1).transform(([period]) => period)]).nullable(),
  question_options: z.array(z.object({ id: z.string() })),
});

export async function saveScoringAction(
  periodId: string,
  questionId: string,
  input: unknown,
): Promise<ActionResult> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  const result = await saveScoring(periodId, questionId, input, {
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

    async getQuestion(id) {
      const row = check(
        await (await deg360())
          .from("period_questions")
          .select("period_id, question_type, periods(status), question_options!question_options_period_question_id_fkey(id)")
          .eq("id", id)
          .maybeSingle(),
      );
      if (!row) return null;
      const question = questionRowSchema.parse(row);
      if (!question.periods) return null;
      return {
        periodId: question.period_id,
        questionType: question.question_type,
        periodStatus: question.periods.status,
        optionIds: question.question_options.map((option) => option.id),
      };
    },

    async saveOptionScores(id, rows) {
      // Only the score column; label, position and routing stay as they are.
      // The question id in the filter keeps an update inside this question.
      const db = await deg360();
      for (const row of rows) {
        check(
          await db
            .from("question_options")
            .update({ score: row.score })
            .eq("id", row.id)
            .eq("period_question_id", id),
        );
      }
    },

    async saveWeight(id, weight) {
      check(await (await deg360()).from("period_questions").update({ weight }).eq("id", id));
    },

    logError: logTo("saveScoringAction"),
  });

  if (result.ok) revalidatePath(`/donemler/${periodId}/puanlama`);
  return result;
}
