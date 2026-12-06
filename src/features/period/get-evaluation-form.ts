// US 1.5.1 – server-only Supabase adapter for the evaluation form.
// The rules live in evaluation-form-data.ts; this file only reads rows and
// calls the database functions. Server client only (RLS applies). Supabase
// error texts go to the server log, never to the user.
import "server-only";

import { connection } from "next/server";

import { getCurrentUser } from "@/lib/auth/guard";
import type { Database } from "@/types/database";

import {
  loadEvaluationForm,
  type EvaluationFormResult,
  type EvaluationReadDeps,
  type FormAssignmentRow,
  type FormOptionRow,
  type FormPeriodRow,
  type FormQuestionRow,
  type FormResponseRow,
} from "./evaluation-form-data";
import { createLazyClient, DatabaseError, type SupabaseServerClient } from "./supabase-deps";

type MyResponseRow = Database["deg360"]["Functions"]["get_my_responses"]["Returns"][number];

/**
 * Reads shared by loading, saving and sending the form (evaluation-actions.ts
 * uses it too), so every entry point checks the same rows the same way.
 */
export function createEvaluationReadDeps(
  supabase: () => Promise<SupabaseServerClient>,
): EvaluationReadDeps {
  return {
    async getCurrentUser() {
      return getCurrentUser(await supabase());
    },

    async fetchAssignment(id): Promise<FormAssignmentRow | null> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("id, rater_id, ratee_id, rater_type, status, period_id, removed_at")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data;
    },

    async fetchPeriod(periodId): Promise<FormPeriodRow | null> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("title, status, ends_at")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data;
    },

    async fetchQuestions(periodId): Promise<FormQuestionRow[]> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("period_questions")
        .select("id, body, position, question_type, rater_types")
        .eq("period_id", periodId)
        .order("position", { ascending: true });
      if (error) throw new DatabaseError(error);
      return data ?? [];
    },

    async fetchOptions(questionIds): Promise<FormOptionRow[]> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("question_options")
        .select("id, period_question_id, label, position, score")
        .in("period_question_id", questionIds)
        .order("position", { ascending: true });
      if (error) throw new DatabaseError(error);
      return data ?? [];
    },

    async fetchResponses(assignmentId): Promise<FormResponseRow[]> {
      // The responses table is closed by RLS; the rater's own answers come
      // only through deg360.get_my_responses.
      const { data, error } = await (await supabase())
        .schema("deg360")
        .rpc("get_my_responses", { p_assignment_id: assignmentId });
      if (error) throw new DatabaseError(error);
      // The generated types show option_id and text_answer as string, but a
      // saved answer has only one of them, so the other is null.
      const rows: MyResponseRow[] = data ?? [];
      return rows.map((row) => ({
        period_question_id: row.period_question_id,
        option_id: row.option_id ?? null,
        text_answer: row.text_answer ?? null,
      }));
    },
  };
}

export async function getEvaluationForm(assignmentId: string): Promise<EvaluationFormResult> {
  // Per-request data (session + DB): wait for a real request under cacheComponents.
  await connection();

  const supabase = createLazyClient();

  return loadEvaluationForm(assignmentId, {
    ...createEvaluationReadDeps(supabase),

    async fetchRateeName(rateeId): Promise<string | null> {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("name, surname")
        .eq("id", rateeId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data ? `${data.name} ${data.surname}`.trim() : null;
    },

    async openAssignment(id) {
      const { error } = await (await supabase())
        .schema("deg360")
        .rpc("open_assignment", { p_assignment_id: id });
      if (error) throw new DatabaseError(error);
    },
  });
}
