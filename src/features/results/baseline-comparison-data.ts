// Server-only Supabase query adapter for baseline vs current comparison (US 2.3.1).
// Read-only, uses normal server client (RLS applies, no admin client).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import { loadParticipants } from "@/features/baseline-inventory-import/load-context";
import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { isRaterType } from "@/lib/rater-types";
import { createClient } from "@/lib/supabase/server";

import {
  loadBaselineComparison,
  type BaselineComparisonData,
  type BaselineComparisonPeriodRow,
  type BaselineComparisonResultRow,
  type CompetencyOption,
  type ParticipantOption,
} from "./baseline-comparison";
import type { PeriodScoreRow, QuestionWeights } from "./period-scores";

/** Chunk size for `.in("id", ...)` user lookups (same guard as US 2.1.2). */
const IDS_PER_REQUEST = 100;

const periodScoreRowSchema = z.object({
  participant_id: z.string(),
  // Any deg360.rater_type; rows of relations outside RATER_TYPES (lead, progress_survey, …) are skipped.
  rater_type: z.string(),
  rater_key: z.string(),
  competency_id: z.string().nullable(),
  period_question_id: z.string(),
  score: z.coerce.number(),
  rater_id: z.string().nullable().optional(),
});

const questionWeightRowSchema = z.object({
  id: z.string(),
  weight: z.coerce.number(),
});

export async function listComparisonParticipants(
  supabase: ServerClient,
): Promise<ParticipantOption[]> {
  const participantRefs = await loadParticipants(supabase);
  if (participantRefs.length === 0) return [];

  const ids = participantRefs.map((ref) => ref.id);
  const rows: ParticipantOption[] = [];
  for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) {
    const { data, error } = await supabase
      .schema("ortak")
      .from("users")
      .select("id, name, surname")
      .in("id", ids.slice(start, start + IDS_PER_REQUEST));
    if (error) {
      throw new Error(`Could not list participants: ${error.message}`);
    }
    for (const row of data ?? []) {
      rows.push({
        id: row.id,
        name: `${row.name} ${row.surname}`.trim() || "Katılımcı",
      });
    }
  }
  return rows;
}

export async function listPeriodScores(
  supabase: ServerClient,
  periodId: string,
): Promise<PeriodScoreRow[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .rpc("get_period_scores", { p_period_id: periodId });
  if (error) {
    throw new Error(`Could not read period scores: ${error.message}`);
  }
  return z
    .array(periodScoreRowSchema)
    .parse(data ?? [])
    .flatMap(({ rater_type, ...row }) => (isRaterType(rater_type) ? [{ ...row, rater_type }] : []));
}

export async function listQuestionWeights(
  supabase: ServerClient,
  periodId: string,
): Promise<QuestionWeights> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("id, weight")
    .eq("period_id", periodId);
  if (error) {
    throw new Error(`Could not read period questions: ${error.message}`);
  }
  const rows = z.array(questionWeightRowSchema).parse(data ?? []);
  return new Map(rows.map((row) => [row.id, row.weight]));
}

export async function getBaselineComparisonData(request: {
  participantId?: string;
  currentPeriodId?: string;
}): Promise<ActionResult<BaselineComparisonData>> {
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadBaselineComparison(request, {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], { supabase: await getSupabase() });
      return auth.ok
        ? { ok: true, userId: auth.user.id, role: auth.user.role }
        : { ok: false, message: auth.message };
    },

    async listParticipants(): Promise<ParticipantOption[]> {
      return listComparisonParticipants(await getSupabase());
    },

    async getParticipant(userId: string): Promise<ParticipantOption | null> {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw new Error(`Could not read participant: ${error.message}`);
      if (!data) return null;
      return {
        id: data.id,
        name: `${data.name} ${data.surname}`.trim() || "Katılımcı",
      };
    },

    async listPeriods(): Promise<BaselineComparisonPeriodRow[]> {
      const supabase = await getSupabase();
      // Do not filter out draft periods here: baseline_inventory and peer_import
      // periods are imported in draft status (US 2.1.1, US 2.1.2, US 2.2.1).
      // Non-import (system) draft periods are filtered in loadBaselineComparison.
      const { data, error } = await supabase
        .schema("deg360")
        .from("periods")
        .select(
          "id, title, source, status, result_status, starts_at, ends_at, published_at, created_at, period_type_weights!period_type_weights_period_id_fkey(evaluation_type, weight)",
        )
        .order("starts_at", { ascending: false });
      if (error) throw new Error(`Could not list periods: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        source: row.source,
        status: row.status,
        resultStatus: row.result_status,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        publishedAt: row.published_at,
        createdAt: row.created_at,
        // The period's own type weights: the "Diğerleri" track is weighted with them.
        typeWeights: Object.fromEntries(
          (row.period_type_weights ?? []).map((w) => [w.evaluation_type, Number(w.weight)]),
        ),
      }));
    },

    async listParticipantResults(
      participantId: string,
      periodIds: readonly string[],
    ): Promise<BaselineComparisonResultRow[]> {
      if (periodIds.length === 0) return [];
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("participant_results")
        .select(
          "period_id, participant_id, competency_id, rater_type, rater_id, avg_score, rater_count, hidden_by_threshold, computed_at",
        )
        .eq("participant_id", participantId)
        .in("period_id", [...periodIds])
        .not("rater_type", "is", null)
        .is("rater_id", null);
      if (error) {
        throw new Error(`Could not read participant results: ${error.message}`);
      }
      return (data ?? []).map((row) => ({
        periodId: row.period_id,
        participantId: row.participant_id,
        competencyId: row.competency_id,
        raterType: row.rater_type,
        raterId: row.rater_id,
        avgScore: row.avg_score === null ? null : Number(row.avg_score),
        raterCount: row.rater_count,
        hiddenByThreshold: row.hidden_by_threshold,
        computedAt: row.computed_at,
      }));
    },

    async listPeriodScores(periodId: string): Promise<PeriodScoreRow[]> {
      return listPeriodScores(await getSupabase(), periodId);
    },

    async listQuestionWeights(periodId: string): Promise<QuestionWeights> {
      return listQuestionWeights(await getSupabase(), periodId);
    },

    async listCompetencies(ids: readonly string[]): Promise<CompetencyOption[]> {
      if (ids.length === 0) return [];
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("competencies")
        .select("id, name")
        .in("id", [...ids]);
      if (error) throw new Error(`Could not read competencies: ${error.message}`);
      return (data ?? []).map((row) => ({ id: row.id, name: row.name }));
    },

    logError(error) {
      console.error("[getBaselineComparisonData]", error);
    },
  });
}
