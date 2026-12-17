// Reads the question page data from Supabase (US 1.2.1 AC6).
// Kept thin: the rules live in load-questions.ts.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { loadQuestions, type QuestionPageData } from "./load-questions";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getQuestionPageData(
  periodId: string,
): Promise<ActionResult<QuestionPageData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadQuestions(periodId, {
    getUserId: session.getUserId,
    canReadQuestions: async () =>
      (await requirePermission("period_questions", "read", { supabase: await supabase() })).ok,

    async getPeriod(id) {
      return check(
        await (await deg360()).from("periods").select("id, title, status, source, iteration_id").eq("id", id).maybeSingle(),
      );
    },

    async listCompetencies() {
      return check(
        await (await deg360()).from("competencies").select("id, name").eq("is_active", true),
      );
    },

    async listQuestions(id) {
      return check(
        await (await deg360())
          .from("period_questions")
          .select(
            "id, position, body, question_type, competency_id, rater_types, allow_multiple, competencies(name), question_options!question_options_period_question_id_fkey(id, label, position, next_question_id, ends_form, score)",
          )
          .eq("period_id", id)
          .order("position"),
      );
    },

    logError: logTo("getQuestionPageData"),
  });
}
