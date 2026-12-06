"use server";

// Server Actions for period questions (US 1.2.1). Kept thin: the rules live in
// add-question.ts and update-options.ts; this file connects them to Supabase.
import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { addQuestion, type AddQuestionDeps } from "./add-question";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";
import {
  type QuestionState,
  type SavedOption,
  updateOptions,
  type UpdateOptionsDeps,
} from "./update-options";

export async function addQuestionAction(
  periodId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const result = await addQuestion(periodId, input, addQuestionDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

export async function updateOptionsAction(
  periodId: string,
  questionId: string,
  input: unknown,
): Promise<ActionResult<{ options: SavedOption[] }>> {
  const result = await updateOptions(questionId, input, updateOptionsDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

function addQuestionDeps(): AddQuestionDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    canAddQuestion: () => session.hasPermission("period_questions", "create"),

    async getPeriod(periodId) {
      const row = check(
        await (await deg360()).from("periods").select("status").eq("id", periodId).maybeSingle(),
      );
      return row === null ? null : { status: row.status };
    },

    async isActiveCompetency(competencyId) {
      const row = check(
        await (await deg360())
          .from("competencies")
          .select("id")
          .eq("id", competencyId)
          .eq("is_active", true)
          .maybeSingle(),
      );
      return row !== null;
    },

    async getMaxPosition(periodId) {
      const row = check(
        await (await deg360())
          .from("period_questions")
          .select("position")
          .eq("period_id", periodId)
          .order("position", { ascending: false })
          .limit(1)
          .maybeSingle(),
      );
      return row === null ? null : Number(row.position);
    },

    async insertQuestion(row) {
      check(await (await deg360()).from("period_questions").insert(row));
    },

    async insertOptions(rows) {
      check(await (await deg360()).from("question_options").insert(rows));
    },

    async deleteQuestion(questionId) {
      check(await (await deg360()).from("period_questions").delete().eq("id", questionId));
    },

    newId: () => crypto.randomUUID(),
    logError: logTo("addQuestionAction"),
  };
}

function updateOptionsDeps(): UpdateOptionsDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    canEditOptions: () => session.hasPermission("question_options", "update"),

    async getQuestion(questionId) {
      const row = check(
        await (await deg360())
          .from("period_questions")
          .select("question_type, periods(status), question_options(id, position)")
          .eq("id", questionId)
          .maybeSingle(),
      );
      return row === null ? null : readQuestionState(row);
    },

    async deleteOptions(questionId, optionIds) {
      check(
        await (await deg360())
          .from("question_options")
          .delete()
          .eq("period_question_id", questionId)
          .in("id", optionIds),
      );
    },

    async saveOptions(rows) {
      // Rows carry id, period_question_id, label and position only, so an
      // existing option keeps its score (T1.2.3) and next_question_id (T1.2.2).
      check(await (await deg360()).from("question_options").upsert(rows, { onConflict: "id" }));
    },

    newId: () => crypto.randomUUID(),
    logError: logTo("updateOptionsAction"),
  };
}

// Embedded rows are checked with Zod here. They can move to the generated
// types in src/types/database.ts in a later PR.
const questionStateRowSchema = z.object({
  question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
  periods: z.object({ status: z.enum(["draft", "active", "closed"]) }),
  question_options: z.array(z.object({ id: z.string(), position: z.number() })),
});

function readQuestionState(row: unknown): QuestionState {
  const parsed = questionStateRowSchema.parse(row);
  return {
    questionType: parsed.question_type,
    periodStatus: parsed.periods.status,
    optionIds: parsed.question_options.map((option) => option.id),
    maxPosition: Math.max(0, ...parsed.question_options.map((option) => option.position)),
  };
}
