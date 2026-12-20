// US 3.3.1 – server-only data for the overall period score and the question
// detail on "/sonuclarim/[periodId]"; US 3.3.4 reads the overall score alone. Thin: rules live in my-period-scores.ts.
// Normal server client (the user's session, RLS applies); the two database
// functions return only the caller's own rows of published periods.
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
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
import { buildWeightBreakdown, type WeightBreakdown } from "./weight-breakdown-rows";
import { callPeriodWeightRpc, toBreakdownWeights } from "./weight-rpc-types";

/** Same roles as the other "Sonuçlarım" pages (my-results-data.ts). */
const MY_RESULTS_ROLES: readonly Role[] = ["katilimci", "mentor", "program_ekibi"];

export type MyPeriodScoresView = {
  overall: MyOverallScore;
  /** US 3.3.2: one score per evaluation type, from the same get_my_scores rows. */
  typeScores: MyTypeScore[];
  questionDetails: MyCompetencyQuestionDetails[];
  /** REV23: which types make up the overall score; null when the weights cannot be read in full. */
  weightBreakdown: WeightBreakdown | null;
};

const periodIdSchema = z.guid();

type Deg360Client = ReturnType<Awaited<ReturnType<ReturnType<typeof lazyClient>>>["schema"]>;

/**
 * Shared steps for both loaders: real request, session and role first
 * (ADR-0005), period id check, then `load`. Technical errors are logged only.
 */
async function loadForMyPeriod<T>(
  periodId: string,
  logError: (error: unknown) => void,
  load: (deg360: Deg360Client, client: ServerClient) => Promise<T>,
): Promise<ActionResult<T>> {
  // Per-request user data: wait for a real request outside try/catch under cacheComponents.
  await connection();
  const supabase = lazyClient();

  try {
    // The user id comes from the session only.
    const auth = await requireRole(MY_RESULTS_ROLES, { supabase: await supabase() });
    if (!auth.ok) return { ok: false, message: auth.message };

    if (!periodIdSchema.safeParse(periodId).success) {
      return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    }

    const client = await supabase();
    return { ok: true, data: await load(client.schema("deg360"), client) };
  } catch (error) {
    logError(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}

/** The caller's get_my_scores rows for one period (overall and type scores). */
async function loadScoreRows(deg360: Deg360Client, periodId: string) {
  return deg360.rpc("get_my_scores", { p_period_id: periodId }).then(check);
}

async function loadOverall(deg360: Deg360Client, periodId: string): Promise<MyOverallScore> {
  return buildMyOverallScore(await loadScoreRows(deg360, periodId));
}

/** Overall period score only (US 3.3.4 comparison): no question scores read. */
export async function getMyOverallScoresData(
  periodId: string,
): Promise<ActionResult<MyOverallScore>> {
  return loadForMyPeriod(periodId, logTo("getMyOverallScoresData"), (deg360) =>
    loadOverall(deg360, periodId),
  );
}

/** Overall and evaluation type scores (US 7.1.1 comparison): one get_my_scores call, no question scores. */
export async function getMyScoreSummaryData(
  periodId: string,
): Promise<ActionResult<Pick<MyPeriodScoresView, "overall" | "typeScores" | "weightBreakdown">>> {
  return loadForMyPeriod(periodId, logTo("getMyScoreSummaryData"), async (deg360, client) => {
    const [scoreRows, weights] = await Promise.all([
      loadScoreRows(deg360, periodId),
      loadTypeWeights(client, periodId),
    ]);
    const typeScores = buildMyTypeScores(scoreRows);
    return {
      overall: buildMyOverallScore(scoreRows),
      typeScores,
      weightBreakdown: buildWeightBreakdown(typeScores, weights),
    };
  });
}

/**
 * REV23: the period's type weights, best effort. The participant cannot read
 * period_type_weights (RLS); get_my_period_weights returns every weighted type
 * of the caller's own published period (a type without a row does not count).
 * A failure here only hides the breakdown.
 */
async function loadTypeWeights(supabase: ServerClient, periodId: string) {
  try {
    return toBreakdownWeights(
      check(await callPeriodWeightRpc(supabase, "get_my_period_weights", { p_period_id: periodId })),
    );
  } catch (error) {
    logTo("getMyPeriodScoresData.weights")(error);
    return null;
  }
}

export async function getMyPeriodScoresData(
  periodId: string,
): Promise<ActionResult<MyPeriodScoresView>> {
  return loadForMyPeriod(periodId, logTo("getMyPeriodScoresData"), async (deg360, client) => {
    const [scoreRows, questionRows, weights] = await Promise.all([
      loadScoreRows(deg360, periodId),
      deg360.rpc("get_my_question_scores", { p_period_id: periodId }).then(check),
      loadTypeWeights(client, periodId),
    ]);
    const typeScores = buildMyTypeScores(scoreRows);
    return {
      overall: buildMyOverallScore(scoreRows),
      typeScores,
      questionDetails: buildMyQuestionDetails(questionRows),
      weightBreakdown: buildWeightBreakdown(typeScores, weights),
    };
  });
}
