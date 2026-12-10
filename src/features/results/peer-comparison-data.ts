// Server-only Supabase query adapter for peer-to-peer period comparison (US 2.3.2).
// Read-only, uses normal server client (RLS applies, no admin client).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { CompetencyOption, ParticipantOption } from "./baseline-comparison";
import {
  listComparisonParticipants,
  listPeriodScores,
  listQuestionWeights,
} from "./baseline-comparison-data";
import {
  loadPeerComparison,
  type PeerComparisonData,
  type PeerComparisonPeriodRow,
  type PeerQuestionRow,
  type PeerResultRow,
} from "./peer-comparison";
import type { PeriodScoreRow, QuestionWeights } from "./period-scores";

export async function getPeerComparisonData(request: {
  participantId?: string;
  firstPeriodId?: string;
  secondPeriodId?: string;
}): Promise<ActionResult<PeerComparisonData>> {
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadPeerComparison(request, {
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

    async listPeriods(): Promise<PeerComparisonPeriodRow[]> {
      const supabase = await getSupabase();
      // Do not filter out draft periods here: peer_import periods are imported
      // in draft status (US 2.2.1). Non-import (system) draft periods are
      // filtered in loadPeerComparison.
      const { data, error } = await supabase
        .schema("deg360")
        .from("periods")
        .select(
          "id, title, source, status, result_status, starts_at, ends_at, published_at",
        )
        .in("source", ["system", "peer_import"])
        .order("starts_at", { ascending: true });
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
      }));
    },

    async listPeerResults(
      participantId: string,
      periodIds: readonly string[],
    ): Promise<PeerResultRow[]> {
      if (periodIds.length === 0) return [];
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("participant_results")
        .select(
          "period_id, participant_id, competency_id, rater_id, avg_score, rater_count, hidden_by_threshold, computed_at",
        )
        .eq("participant_id", participantId)
        .eq("rater_type", "teammate")
        .in("period_id", [...periodIds])
        .is("rater_id", null);
      if (error) {
        throw new Error(`Could not read peer results: ${error.message}`);
      }
      return (data ?? []).map((row) => ({
        periodId: row.period_id,
        participantId: row.participant_id,
        competencyId: row.competency_id,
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

    async listPeriodQuestions(
      periodIds: readonly string[],
    ): Promise<PeerQuestionRow[]> {
      if (periodIds.length === 0) return [];
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("period_questions")
        .select("period_id, competency_id, bank_question_id, body, rater_types")
        .in("period_id", [...periodIds]);
      if (error) {
        throw new Error(`Could not read period questions: ${error.message}`);
      }
      return (data ?? []).map((row) => ({
        periodId: row.period_id,
        competencyId: row.competency_id,
        bankQuestionId: row.bank_question_id,
        body: row.body,
        raterTypes: row.rater_types,
      }));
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
      console.error("[getPeerComparisonData]", error);
    },
  });
}
