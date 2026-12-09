// US 3.3.1 – server-only data for the overall period score and the question
// detail on "/sonuclarim/[periodId]". Thin: rules live in my-period-scores.ts.
// Normal server client (the user's session, RLS applies); the two database
// functions return only the caller's own rows of published periods.
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";

import { RESULT_MESSAGES } from "./messages";
import {
  buildMyOverallScore,
  buildMyQuestionDetails,
  buildMyTypeScores,
  type MyCompetencyQuestionDetails,
  type MyOverallScore,
  type MyTypeScore,
} from "./my-period-scores";
import { check, lazyClient, logTo } from "./supabase-deps";

/** Same roles as the other "Sonuçlarım" pages (my-results-data.ts). */
const MY_RESULTS_ROLES: readonly Role[] = ["katilimci", "mentor", "program_ekibi"];

export type MyPeriodScoresView = {
  overall: MyOverallScore;
  /** US 3.3.2: one score per evaluation type, from the same get_my_scores rows. */
  typeScores: MyTypeScore[];
  questionDetails: MyCompetencyQuestionDetails[];
};

const periodIdSchema = z.guid();
const logError = logTo("getMyPeriodScoresData");

export async function getMyPeriodScoresData(
  periodId: string,
): Promise<ActionResult<MyPeriodScoresView>> {
  // Per-request user data: wait for a real request outside try/catch under cacheComponents.
  await connection();
  const supabase = lazyClient();

  try {
    // Session and role first (ADR-0005); the user id comes from the session only.
    const auth = await requireRole(MY_RESULTS_ROLES, { supabase: await supabase() });
    if (!auth.ok) return { ok: false, message: auth.message };

    if (!periodIdSchema.safeParse(periodId).success) {
      return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    }

    const deg360 = (await supabase()).schema("deg360");
    const [scoreRows, questionRows] = await Promise.all([
      deg360.rpc("get_my_scores", { p_period_id: periodId }).then(check),
      deg360.rpc("get_my_question_scores", { p_period_id: periodId }).then(check),
    ]);

    return {
      ok: true,
      data: {
        overall: buildMyOverallScore(scoreRows),
        typeScores: buildMyTypeScores(scoreRows),
        questionDetails: buildMyQuestionDetails(questionRows),
      },
    };
  } catch (error) {
    // Technical details go to the server log only.
    logError(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}
