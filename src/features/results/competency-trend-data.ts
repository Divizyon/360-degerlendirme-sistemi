// Server-only Supabase query adapter for chronological competency development (US 2.3.4).
// Read-only, uses normal server client (RLS applies, no admin client).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type {
  BaselineComparisonPeriodRow,
  BaselineComparisonResultRow,
  CompetencyOption,
  ParticipantOption,
} from "./baseline-comparison";
import {
  listComparisonParticipants,
  listPeriodScores,
  listQuestionWeights,
} from "./baseline-comparison-data";
import {
  loadCompetencyTrend,
  type CompetencyTrendData,
} from "./competency-trend";
import { readRound } from "@/features/period/period-round-label";

export async function getCompetencyTrendData(request: {
  participantId?: string;
  competencyId?: string;
}): Promise<ActionResult<CompetencyTrendData>> {
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadCompetencyTrend(request, {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], { supabase: await getSupabase() });
      return auth.ok ? { ok: true, role: auth.user.role } : { ok: false, message: auth.message };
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
      // Non-import (system) draft periods are filtered in loadCompetencyTrend.
      const { data, error } = await supabase
        .schema("deg360")
        .from("periods")
        // GEÇİCİ: round is not in src/types/database.ts yet; read with readRound.
        .select(
          "id, title, source, status, result_status, starts_at, ends_at, published_at, created_at, sprint_id, team_id, round" as "id, title, source, status, result_status, starts_at, ends_at, published_at, created_at, sprint_id, team_id",
        )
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
        createdAt: row.created_at,
        sprintId: row.sprint_id,
        teamId: row.team_id,
        round: readRound(row),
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

    async listPeriodScores(periodId: string) {
      return listPeriodScores(await getSupabase(), periodId);
    },

    async listQuestionWeights(periodId: string) {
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
      console.error("[getCompetencyTrendData]", error);
    },
  });
}
