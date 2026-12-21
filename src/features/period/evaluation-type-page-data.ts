// Reads the evaluation type page of a period (/donemler/{periodId}/tur/<tur>, task 029).
// Role check, period and assignments come from the period page loader
// (`program_ekibi`, before any other read). This file adds the period's
// questions, the scores (deg360.get_period_scores: per-period rater key, no
// peer identity) and, for the progress survey, the open answers
// (deg360.get_period_comments). Read only; the user's session, so RLS applies.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import {
  toTypeScoreRow,
  TYPE_PAGE_MESSAGES,
  type TypeCommentRow,
  type TypeQuestion,
  type TypeScoreRow,
} from "./evaluation-type-page";
import { getPeriodDetailData, type PeriodDetailData } from "./period-detail-data";
import { createLazyClient, DatabaseError, type SupabaseServerClient } from "./supabase-deps";

export type EvaluationTypePageData = Pick<PeriodDetailData, "period" | "assignments"> & {
  questions: TypeQuestion[];
  scores: TypeScoreRow[];
  comments: TypeCommentRow[];
};

export async function getEvaluationTypePageData(
  periodId: string,
  key: EvaluationTypeKey,
): Promise<ActionResult<EvaluationTypePageData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();

  // Session and role check first (inside the period page loader).
  const detail = await getPeriodDetailData(periodId);
  if (!detail.ok) return detail;
  const { period, assignments } = detail.data;

  const raterTypes: readonly string[] = evaluationTypeOf(key).raterTypes;

  try {
    const client = await createLazyClient()();
    const deg360 = client.schema("deg360");
    const [questions, scores, comments] = await Promise.all([
      deg360
        .from("period_questions")
        .select("id, body, position, question_type, rater_types")
        .eq("period_id", period.id),
      readScores(client, period.id),
      // Only the progress survey shows open answers ("Öneriler").
      key === "progress_survey" ? readComments(client, period.id) : Promise.resolve([]),
    ]);
    if (questions.error) throw new DatabaseError(questions.error);

    return {
      ok: true,
      data: {
        period,
        assignments,
        questions: (questions.data ?? []).map((row) => ({
          id: row.id,
          body: row.body,
          position: row.position,
          questionType: row.question_type,
          raterTypes: row.rater_types,
        })),
        scores: scores.filter((row) => raterTypes.includes(row.raterType)),
        comments: comments
          .filter((row) => raterTypes.includes(row.rater_type))
          .map((row) => ({ raterType: row.rater_type, texts: row.texts ?? [] })),
      },
    };
  } catch (error) {
    // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
    console.error("[getEvaluationTypePageData]", error);
    return { ok: false, message: TYPE_PAGE_MESSAGES.loadFailed };
  }
}

async function readComments(
  client: SupabaseServerClient,
  periodId: string,
): Promise<{ rater_type: string; texts: string[] | null }[]> {
  const { data, error } = await client.schema("deg360").rpc("get_period_comments", { p_period_id: periodId });
  if (error) throw new DatabaseError(error);
  return data ?? [];
}

/** Scores with a per-period rater key; the RPC's rater_id is dropped here. */
async function readScores(client: SupabaseServerClient, periodId: string): Promise<TypeScoreRow[]> {
  const { data, error } = await client.schema("deg360").rpc("get_period_scores", { p_period_id: periodId });
  if (error) throw new DatabaseError(error);
  return (data ?? []).map(toTypeScoreRow);
}
