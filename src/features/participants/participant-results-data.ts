// Server-only Supabase adapter for /katilimcilar/[participantId].
// Bulk queries only; no N+1. Never selects rater_id for display.
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadParticipantSprintResults,
  type ParticipantDetailParams,
  type ParticipantResultsLoadResult,
  type ParticipantSprintPeriodOption,
} from "./participant-results";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getParticipantSprintResultsData(
  participantId: string,
  params: ParticipantDetailParams,
): Promise<ParticipantResultsLoadResult> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadParticipantSprintResults(participantId, params, {
    async authorize() {
      const auth = await requireRole(["program_ekibi", "direktor"], {
        supabase: await getSupabase(),
        audit: { resource: "participant_results_page" },
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return {
        ok: true,
        role: auth.user.role === "direktor" ? "direktor" : "program_ekibi",
      };
    },

    async fetchUser(id) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read user: ${error.message}`);
      return data;
    },

    async fetchSprintPeriodsForParticipant(id, role): Promise<ParticipantSprintPeriodOption[]> {
      const supabase = await getSupabase();
      const deg360 = supabase.schema("deg360");
      const ortak = supabase.schema("ortak");

      const periodIdRows =
        role === "direktor"
          ? await deg360
              .from("participant_results")
              .select("period_id")
              .eq("participant_id", id)
          : await deg360
              .from("period_participants")
              .select("period_id")
              .eq("participant_id", id)
              .is("removed_at", null);

      if (periodIdRows.error) {
        throw new Error(`Could not read participant periods: ${periodIdRows.error.message}`);
      }

      const periodIds = [
        ...new Set((periodIdRows.data ?? []).map((row) => row.period_id)),
      ];
      if (periodIds.length === 0) return [];

      const { data: periodRows, error: periodError } = await deg360
        .from("periods")
        .select("id, title, sprint_id, team_id, result_status, starts_at, published_at")
        .in("id", periodIds)
        .not("sprint_id", "is", null)
        .order("starts_at", { ascending: false });
      if (periodError) {
        throw new Error(`Could not read sprint periods: ${periodError.message}`);
      }

      const sprintIds = [
        ...new Set(
          (periodRows ?? [])
            .map((row) => row.sprint_id)
            .filter((value): value is number => value !== null),
        ),
      ];
      const teamIds = [
        ...new Set(
          (periodRows ?? [])
            .map((row) => row.team_id)
            .filter((value): value is number => value !== null),
        ),
      ];

      const [sprintsResult, teamsResult] = await Promise.all([
        sprintIds.length > 0
          ? ortak.from("sprints").select("id, name").in("id", sprintIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
        teamIds.length > 0
          ? ortak.from("squads").select("id, name").in("id", teamIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
      ]);

      if (sprintsResult.error) {
        throw new Error(`Could not read sprints: ${sprintsResult.error.message}`);
      }
      if (teamsResult.error) {
        throw new Error(`Could not read squads: ${teamsResult.error.message}`);
      }

      const sprintNameById = new Map(
        (sprintsResult.data ?? []).map((row) => [row.id, row.name]),
      );
      const teamNameById = new Map(
        (teamsResult.data ?? []).map((row) => [row.id, row.name]),
      );

      return (periodRows ?? []).map((row) => ({
        id: row.id,
        title: row.title?.trim() || "Sprint değerlendirmesi",
        sprintName: row.sprint_id !== null ? (sprintNameById.get(row.sprint_id) ?? null) : null,
        teamName: row.team_id !== null ? (teamNameById.get(row.team_id) ?? null) : null,
        resultStatus: row.result_status,
        startsAt: row.starts_at,
        publishedAt: row.published_at,
      }));
    },

    async fetchParticipantResults(periodId, id) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("participant_results")
        .select("competency_id, rater_type, avg_score, hidden_by_threshold, level_id")
        .eq("period_id", periodId)
        .eq("participant_id", id);
      if (error) {
        throw new Error(`Could not read participant results: ${error.message}`);
      }
      return (data ?? []).map((row) => ({
        competencyId: row.competency_id,
        raterType: row.rater_type,
        avgScore: row.avg_score,
        hiddenByThreshold: row.hidden_by_threshold,
        levelId: row.level_id,
      }));
    },

    async fetchParticipantTypeScores(periodId, id) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("participant_type_scores")
        .select("evaluation_type, score")
        .eq("period_id", periodId)
        .eq("participant_id", id);
      if (error) {
        throw new Error(`Could not read participant type scores: ${error.message}`);
      }
      return (data ?? []).map((row) => ({
        evaluationType: row.evaluation_type,
        score: row.score,
      }));
    },

    async fetchScoreLevels(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("score_levels")
        .select("id, label, min_score, max_score, rater_type")
        .eq("period_id", periodId);
      if (error) throw new Error(`Could not read score levels: ${error.message}`);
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
      if (error) throw new Error(`Could not read competencies: ${error.message}`);
      return data ?? [];
    },

    async fetchTypeWeights(periodId) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .from("period_type_weights")
        .select("evaluation_type, weight")
        .eq("period_id", periodId);
      if (error) {
        // Director lacks period_type_weights:read under RLS; fall back cleanly.
        return [];
      }
      return (data ?? []).map((row) => ({
        evaluationType: row.evaluation_type,
        weight: row.weight,
      }));
    },

    async fetchQuestionScoreSources(periodId, id, role) {
      // Director does not have responses/period_questions read permission under RLS.
      if (role === "direktor") {
        return { assignments: [], responses: [], questions: [] };
      }

      const supabase = await getSupabase();
      const deg360 = supabase.schema("deg360");

      const { data: assignmentsData, error: assignmentsError } = await deg360
        .from("assignments")
        .select("id, rater_type")
        .eq("period_id", periodId)
        .eq("ratee_id", id)
        .eq("status", "completed")
        .is("removed_at", null)
        .in("rater_type", ["self", "teammate", "mentor", "program_team"]);
      if (assignmentsError) {
        throw new Error(`Could not read assignments: ${assignmentsError.message}`);
      }

      const assignments = (assignmentsData ?? []).map((row) => ({
        id: row.id,
        raterType: row.rater_type,
      }));
      if (assignments.length === 0) {
        return { assignments: [], responses: [], questions: [] };
      }

      const assignmentIds = assignments.map((row) => row.id);
      const [responsesRows, questionsResult] = await Promise.all([
        fetchAllPages(async (from, to) => {
          const { data, error } = await deg360
            .from("responses")
            .select("assignment_id, period_question_id, score, cannot_evaluate")
            .in("assignment_id", assignmentIds)
            .order("id")
            .range(from, to);
          if (error) throw new Error(`Could not read responses: ${error.message}`);
          return data ?? [];
        }),
        deg360
          .from("period_questions")
          .select("id, competency_id, body, position")
          .eq("period_id", periodId)
          .order("position"),
      ]);

      if (questionsResult.error) {
        throw new Error(`Could not read questions: ${questionsResult.error.message}`);
      }

      return {
        assignments,
        responses: responsesRows.map((row) => ({
          assignmentId: row.assignment_id,
          periodQuestionId: row.period_question_id,
          score: row.score,
          cannotEvaluate: row.cannot_evaluate,
        })),
        questions: (questionsResult.data ?? []).map((row) => ({
          id: row.id,
          competencyId: row.competency_id,
          body: row.body,
          position: row.position,
        })),
      };
    },
  });
}
