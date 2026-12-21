// Server-only Supabase adapter for Tab B ("Değerlendirmelerim": published evaluations about me).
// STRICT ANONYMITY: Uses ONLY session-scoped my-* RPCs. Never accepts a participantId from URL
// and never queries deg360.responses directly.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { callCommentRpc } from "@/lib/comment-rpc";
import { createClient } from "@/lib/supabase/server";
import { callPeriodWeightRpc, toBreakdownWeights } from "@/features/results/weight-rpc-types";
import type { MyResultRpcRow } from "@/features/results/load-my-results";
import type { MyScoreRpcRow } from "@/features/results/my-period-scores";

import {
  loadReceivedEvaluations,
  type ReceivedEvaluationsData,
  type ReceivedEvaluationsParams,
  type ReceivedPeriodOption,
} from "./received-evaluations";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getReceivedEvaluationsData(
  params: ReceivedEvaluationsParams,
): Promise<ActionResult<ReceivedEvaluationsData>> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadReceivedEvaluations(params, {
    async authorize() {
      const auth = await requireRole(["katilimci", "mentor", "program_ekibi"], {
        supabase: await getSupabase(),
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
    },

    async fetchIterations() {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("iterations")
        .select("id, name, starts_on, ends_on");
      if (error) throw new Error(`Could not read iterations: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
      }));
    },

    async fetchVisiblePeriods(userId): Promise<ReceivedPeriodOption[]> {
      const supabase = await getSupabase();
      const deg360 = supabase.schema("deg360");
      const ortak = supabase.schema("ortak");

      const { data: myAssignments, error: aErr } = await deg360
        .from("assignments")
        .select("period_id")
        .eq("ratee_id", userId)
        .is("removed_at", null);
      const { data: myResultRows } = await deg360.rpc("get_my_results");
      const typedResultRows = (myResultRows ?? []) as MyResultRpcRow[];

      if (aErr) throw new Error(`Could not read assignments: ${aErr.message}`);

      const periodIds = [
        ...new Set([
          ...(myAssignments ?? []).map((row) => row.period_id),
          ...typedResultRows.map((row) => row.period_id),
        ]),
      ];
      if (periodIds.length === 0) return [];

      const { data: periodRows, error: pErr } = await deg360
        .from("periods")
        .select("id, iteration_id, title, sprint_id, team_id, status, result_status, starts_at")
        .in("id", periodIds)
        .neq("status", "draft")
        .order("starts_at", { ascending: false });
      if (pErr) throw new Error(`Could not read periods: ${pErr.message}`);

      const sprintIds = [
        ...new Set(
          (periodRows ?? [])
            .map((p) => p.sprint_id)
            .filter((id): id is number => id !== null),
        ),
      ];
      const teamIds = [
        ...new Set(
          (periodRows ?? [])
            .map((p) => p.team_id)
            .filter((id): id is number => id !== null),
        ),
      ];

      const [sprintsResult, squadsResult] = await Promise.all([
        sprintIds.length > 0
          ? ortak.from("sprints").select("id, name").in("id", sprintIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
        teamIds.length > 0
          ? ortak.from("squads").select("id, name").in("id", teamIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
      ]);

      const sprintsById = new Map(
        (sprintsResult.data ?? []).map((s) => [s.id, s.name]),
      );
      const squadsById = new Map(
        (squadsResult.data ?? []).map((s) => [s.id, s.name]),
      );

      return (periodRows ?? [])
        .filter((p) => p.status !== "draft")
        .map((p) => ({
          id: p.id,
          iterationId: p.iteration_id,
          title: p.title?.trim() || "Değerlendirme dönemi",
          sprintName: p.sprint_id !== null ? (sprintsById.get(p.sprint_id) ?? null) : null,
          teamName: p.team_id !== null ? (squadsById.get(p.team_id) ?? null) : null,
          status: p.status as Exclude<typeof p.status, "draft">,
          resultStatus: p.result_status,
          startsAt: p.starts_at,
        }));
    },

    async fetchSelfTask(userId, periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("assignments")
        .select("id, status")
        .eq("period_id", periodId)
        .eq("rater_id", userId)
        .eq("rater_type", "self")
        .is("removed_at", null)
        .maybeSingle();
      if (error) return null;
      return data;
    },

    async fetchMyResults(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .rpc("get_my_results", { p_period_id: periodId });
      if (error) throw new Error(`Could not read my results: ${error.message}`);
      const rows = (data ?? []) as MyResultRpcRow[];
      return rows.map((row) => ({
        periodId: row.period_id,
        competencyId: row.competency_id,
        raterType: row.rater_type,
        avgScore: row.avg_score,
        raterCount: row.rater_count,
        hiddenByThreshold: row.hidden_by_threshold,
      }));
    },

    async fetchMyScores(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .rpc("get_my_scores", { p_period_id: periodId });
      if (error) throw new Error(`Could not read my scores: ${error.message}`);
      const rows = (data ?? []) as MyScoreRpcRow[];
      return rows.map((row) => ({
        evaluationType: row.evaluation_type,
        score: row.score,
        hidden: row.hidden,
      }));
    },

    async fetchMyComments(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await callCommentRpc(
        supabase,
        "get_my_comments_v3",
        { p_period_id: periodId },
      );
      if (error) throw new Error(`Could not read my comments: ${error.message}`);
      const rows = (data ?? []) as {
        competency_id: string | null;
        competency_name?: string | null;
        rater_type: string | null;
        texts: string[] | null;
      }[];
      // Intentionally drop rater_id right here so it can never reach UI code.
      return rows.map((row) => ({
        competencyId: row.competency_id,
        competencyName: row.competency_name ?? null,
        raterType: row.rater_type,
        texts: row.texts ?? [],
      }));
    },

    async fetchMyWeights(periodId) {
      try {
        const supabase = await getSupabase();
        const { data, error } = await callPeriodWeightRpc(
          supabase,
          "get_my_period_weights",
          { p_period_id: periodId },
        );
        if (error) return [];
        const weights = toBreakdownWeights(data ?? []);
        return (weights ?? []).map((w) => ({
          evaluationType: w.typeId,
          weight: w.weight,
        }));
      } catch {
        return [];
      }
    },

    async fetchScoreLevels(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("score_levels")
        .select("id, label, min_score, max_score, rater_type")
        .eq("period_id", periodId);
      if (error) return [];
      return (data ?? []).map((row) => ({
        id: row.id,
        label: row.label,
        minScore: row.min_score,
        maxScore: row.max_score,
        raterType: row.rater_type,
      }));
    },

    async fetchCompetencies(ids) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("competencies")
        .select("id, name")
        .in("id", [...ids]);
      if (error) return [];
      return data ?? [];
    },
  });
}
