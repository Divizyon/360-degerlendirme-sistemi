"use server";

// Server Action for answer-based routing (US 1.2.2). Kept thin: the rules live
// in save-route.ts and routing-rules.ts; this file connects them to Supabase.
import "server-only";

import { revalidatePath } from "next/cache";

import { check, lazyClient, logTo, sessionDeps } from "@/features/period-question/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { ROUTING_QUESTION_COLUMNS, toRoutingQuestions } from "./routing-rows";
import { saveRoute, type SaveRouteDeps } from "./save-route";
import type { RouteChoice } from "./schemas";

export async function saveRouteAction(
  periodId: string,
  questionId: string,
  optionId: string,
  input: unknown,
): Promise<ActionResult<RouteChoice>> {
  const result = await saveRoute(periodId, questionId, optionId, input, saveRouteDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

function saveRouteDeps(): SaveRouteDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    // A rule is a column of question_options, so it needs the same permission
    // as editing options (US 1.2.1 AC4).
    canEditRoutes: async () =>
      (await requirePermission("question_options", "update", { supabase: await supabase() })).ok,

    async getPeriodRouting(periodId) {
      const period = check(
        await (await deg360()).from("periods").select("status").eq("id", periodId).maybeSingle(),
      );
      if (period === null) return null;

      const rows = check(
        await (await deg360())
          .from("period_questions")
          .select(ROUTING_QUESTION_COLUMNS)
          .eq("period_id", periodId),
      );
      return { status: period.status, questions: toRoutingQuestions(rows) };
    },

    async setRoute(questionId, optionId, route) {
      // Only the two routing columns are written; label, position and score
      // stay. ends_form = true needs next_question_id empty (database check).
      check(
        await (await deg360())
          .from("question_options")
          .update({ next_question_id: route.nextQuestionId, ends_form: route.endsForm })
          .eq("id", optionId)
          .eq("period_question_id", questionId),
      );
    },

    logError: logTo("saveRouteAction"),
  };
}
