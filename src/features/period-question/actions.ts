"use server";

// Server Actions for period questions (US 1.2.1, US 1.2.7). Kept thin: the
// rules live in add-question.ts, update-options.ts, edit-question.ts and
// remove-question.ts; this file connects them to Supabase.
import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { addQuestion, type AddQuestionDeps } from "./add-question";
import { editQuestion, type EditQuestionDeps } from "./edit-question";
import { removeQuestion, type RemoveQuestionDeps } from "./remove-question";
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

export async function editQuestionAction(
  periodId: string,
  questionId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const result = await editQuestion(periodId, questionId, input, editQuestionDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

export async function removeQuestionAction(
  periodId: string,
  questionId: string,
): Promise<ActionResult> {
  const result = await removeQuestion(periodId, questionId, removeQuestionDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

function deg360Of(supabase: ReturnType<typeof lazyClient>) {
  return async () => (await supabase()).schema("deg360");
}
type Deg360 = ReturnType<typeof deg360Of>;

function addQuestionDeps(): AddQuestionDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    canAddQuestion: async () =>
      (await requirePermission("period_questions", "create", { supabase: await supabase() })).ok,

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
    canEditOptions: async () =>
      (await requirePermission("question_options", "update", { supabase: await supabase() })).ok,

    getQuestion: (questionId) => getQuestionState(deg360, questionId),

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

function editQuestionDeps(): EditQuestionDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = deg360Of(supabase);

  return {
    getUserId: session.getUserId,
    canEditQuestion: async () =>
      (await requirePermission("period_questions", "update", { supabase: await supabase() })).ok,
    getQuestion: (periodId, questionId) => getQuestionState(deg360, questionId, periodId),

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

    async updateQuestion(questionId, row) {
      // Only the columns in `row`; bank_question_id stays as it is (AC2).
      const rows = check(
        await (await deg360()).from("period_questions").update(row).eq("id", questionId).select("id"),
      );
      return (rows ?? []).length > 0;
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
      check(await (await deg360()).from("question_options").upsert(rows, { onConflict: "id" }));
    },

    async insertOptions(rows) {
      check(await (await deg360()).from("question_options").insert(rows));
    },

    newId: () => crypto.randomUUID(),
    logError: logTo("editQuestionAction"),
  };
}

function removeQuestionDeps(): RemoveQuestionDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = deg360Of(supabase);

  return {
    getUserId: session.getUserId,
    canRemoveQuestion: async () =>
      (await requirePermission("period_questions", "delete", { supabase: await supabase() })).ok,

    async getQuestion(periodId, questionId) {
      const state = await getQuestionState(deg360, questionId, periodId);
      return state === null ? null : { periodStatus: state.periodStatus };
    },

    async clearRoutesTo(periodId, questionId) {
      const db = await deg360();
      check(
        await db
          .from("question_options")
          .update({ next_question_id: null })
          .eq("next_question_id", questionId),
      );
      check(
        await db
          .from("period_questions")
          .update({ default_next_question_id: null })
          .eq("period_id", periodId)
          .eq("default_next_question_id", questionId),
      );
    },

    async deleteAllOptions(questionId) {
      check(
        await (await deg360()).from("question_options").delete().eq("period_question_id", questionId),
      );
    },

    async deleteQuestion(questionId) {
      // Only the period's copy. deg360.question_bank is never touched (AC2).
      const rows = check(
        await (await deg360()).from("period_questions").delete().eq("id", questionId).select("id"),
      );
      return (rows ?? []).length > 0;
    },

    logError: logTo("removeQuestionAction"),
  };
}

/**
 * Type, period status and saved options of a question. With `periodId`, a
 * question of another period counts as not found.
 */
async function getQuestionState(
  deg360: Deg360,
  questionId: string,
  periodId?: string,
): Promise<QuestionState | null> {
  let query = (await deg360())
    .from("period_questions")
    .select("question_type, periods(status), question_options!question_options_period_question_id_fkey(id, position)")
    .eq("id", questionId);
  if (periodId) query = query.eq("period_id", periodId);
  const row = check(await query.maybeSingle());
  return row === null ? null : readQuestionState(row);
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
