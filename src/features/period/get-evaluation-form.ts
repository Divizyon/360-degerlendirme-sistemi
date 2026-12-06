// US 1.5.1 – server-only Supabase adapter for reading one evaluation form.
// The rules live in evaluation-form-data.ts; this file only reads the rows.
// Server client only (RLS applies). Supabase error texts go to the server log,
// never to the user.
import "server-only";

import { connection } from "next/server";

import { getCurrentUser } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadEvaluationForm,
  type EvaluationFormResult,
  type FormAssignmentRow,
  type FormOptionRow,
  type FormPeriodRow,
  type FormQuestionRow,
  type FormResponseRow,
} from "./evaluation-form-data";

export async function getEvaluationForm(assignmentId: string): Promise<EvaluationFormResult> {
  // Per-request data (session + DB): wait for a real request under cacheComponents.
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadEvaluationForm(assignmentId, {
    async getCurrentUser() {
      const supabase = await getSupabase();
      return getCurrentUser(supabase);
    },

    async fetchAssignment(id): Promise<FormAssignmentRow | null> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("assignments")
        .select("id, rater_id, ratee_id, rater_type, status, period_id")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read assignment: ${error.message}`);
      return data;
    },

    async fetchPeriod(periodId): Promise<FormPeriodRow | null> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("periods")
        .select("title, status, ends_at")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new Error(`Could not read period: ${error.message}`);
      return data;
    },

    async fetchRateeName(rateeId): Promise<string | null> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("users")
        .select("name, surname")
        .eq("id", rateeId)
        .maybeSingle();
      if (error) throw new Error(`Could not read user: ${error.message}`);
      return data ? `${data.name} ${data.surname}`.trim() : null;
    },

    async fetchQuestions(periodId): Promise<FormQuestionRow[]> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("period_questions")
        .select("id, body, position, question_type")
        .eq("period_id", periodId)
        .order("position", { ascending: true });
      if (error) throw new Error(`Could not read period questions: ${error.message}`);
      return data ?? [];
    },

    async fetchOptions(questionIds): Promise<FormOptionRow[]> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("question_options")
        .select("id, period_question_id, label, position, score")
        .in("period_question_id", questionIds)
        .order("position", { ascending: true });
      if (error) throw new Error(`Could not read question options: ${error.message}`);
      return data ?? [];
    },

    async fetchResponses(id): Promise<FormResponseRow[]> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("responses")
        .select("period_question_id, option_id, score, text_answer")
        .eq("assignment_id", id);
      if (error) throw new Error(`Could not read responses: ${error.message}`);
      return data ?? [];
    },
  });
}
