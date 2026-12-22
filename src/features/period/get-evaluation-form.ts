// US 1.5.1 – server-only Supabase adapter for the evaluation form.
// The rules live in evaluation-form-data.ts; this file only reads rows and
// calls the database functions. Server client only (RLS applies). Supabase
// error texts go to the server log, never to the user.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";

import {
  loadEvaluationForm,
  toFormResponseRow,
  type EvaluationFormResult,
  type EvaluationReadDeps,
  type FormAssignmentRow,
  type FormOptionRow,
  type FormPeriodRow,
  type FormQuestionRow,
  type FormResponseRow,
  type MyResponseRow,
} from "./evaluation-form-data";
import { isInventorySource, PERIOD_SOURCE_LABELS } from "./schemas";
import { createLazyClient, DatabaseError, type SupabaseServerClient } from "./supabase-deps";

/**
 * Reads shared by loading, saving and sending the form (evaluation-actions.ts
 * uses it too), so every entry point checks the same rows the same way.
 */
export function createEvaluationReadDeps(
  supabase: () => Promise<SupabaseServerClient>,
): EvaluationReadDeps {
  return {
    async authorize() {
      const auth = await requireRole(ROLES, { supabase: await supabase() });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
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
        .select("title, source, status, ends_at")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (!data) return null;
      const { source, title, ...row } = data;
      return { ...row, title: title?.trim() || (isInventorySource(source) ? PERIOD_SOURCE_LABELS[source] : null) };
    },

    async fetchQuestions(periodId): Promise<FormQuestionRow[]> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("period_questions")
        .select("id, body, position, question_type, rater_types, competencies(name)")
        .eq("period_id", periodId)
        .order("position", { ascending: true });
      if (error) throw new DatabaseError(error);
      // Yetkinlik adı yalnız formdaki etiket için (competencies: oturum açan okur).
      return (data ?? []).map(({ competencies, ...row }) => {
        const competency = Array.isArray(competencies) ? competencies[0] : competencies;
        return { ...row, competency_name: competency?.name ?? null };
      });
    },

    async fetchOptions(questionIds): Promise<FormOptionRow[]> {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("question_options")
        .select("id, period_question_id, label, position, score, next_question_id, ends_form")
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
      const rows: MyResponseRow[] = data ?? [];
      return rows.map(toFormResponseRow);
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
