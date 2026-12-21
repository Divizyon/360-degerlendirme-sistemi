// Server-only Supabase adapter for /katilimcilar/[participantId].
// Bulk queries only; no N+1. Never queries raw deg360.responses (revoked for authenticated)
// and never selects rater_id for display.
import "server-only";

import { connection } from "next/server";

import { z } from "zod";

import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

const inventorySectionRowSchema = z.object({
  participant_id: z.string(),
  section: z.string(),
  section_position: z.number(),
  baseline_period_id: z.string().nullable(),
  end_period_id: z.string().nullable(),
  baseline_score: z.number().nullable(),
  end_score: z.number().nullable(),
});

import {
  isInventorySource,
  loadParticipantSprintResults,
  type ParticipantDetailParams,
  type ParticipantPeriodSource,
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

    async fetchPeriodsForParticipant(
      id,
      role,
      scope,
    ): Promise<ParticipantSprintPeriodOption[]> {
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

      let periodQuery = deg360
        .from("periods")
        .select("id, title, source, sprint_id, team_id, result_status, starts_at, published_at")
        .in("id", periodIds)
        .order("starts_at", { ascending: false });

      periodQuery =
        scope === "bagimsiz"
          ? periodQuery.is("sprint_id", null)
          : periodQuery.not("sprint_id", "is", null);

      const { data: periodRows, error: periodError } = await periodQuery;
      if (periodError) {
        throw new Error(`Could not read periods: ${periodError.message}`);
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

      const hasInventory = (periodRows ?? []).some((row) =>
        isInventorySource(row.source as ParticipantPeriodSource),
      );

      const [sprintsResult, teamsResult, memberSquadResult] = await Promise.all([
        sprintIds.length > 0
          ? ortak.from("sprints").select("id, name").in("id", sprintIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
        teamIds.length > 0
          ? ortak.from("squads").select("id, name").in("id", teamIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
        hasInventory
          ? ortak
              .from("squad_members")
              .select("squad_id")
              .eq("user_id", id)
              .eq("member_role", "uye")
              .is("left_on", null)
              .limit(1)
          : Promise.resolve({ data: [] as { squad_id: number }[], error: null }),
      ]);

      if (sprintsResult.error) {
        throw new Error(`Could not read sprints: ${sprintsResult.error.message}`);
      }
      if (teamsResult.error) {
        throw new Error(`Could not read squads: ${teamsResult.error.message}`);
      }

      const teamNameById = new Map(
        (teamsResult.data ?? []).map((row) => [row.id, row.name]),
      );

      let participantSquadName: string | null = null;
      const memberSquadId = memberSquadResult.data?.[0]?.squad_id;
      if (memberSquadId !== undefined) {
        const known = teamNameById.get(memberSquadId);
        if (known) {
          participantSquadName = known;
        } else {
          const { data: sq } = await ortak
            .from("squads")
            .select("name")
            .eq("id", memberSquadId)
            .maybeSingle();
          participantSquadName = sq?.name ?? null;
        }
      }

      const sprintNameById = new Map(
        (sprintsResult.data ?? []).map((row) => [row.id, row.name]),
      );

      return (periodRows ?? []).map((row) => {
        const source = row.source as ParticipantPeriodSource;
        const periodTeamName =
          row.team_id !== null ? (teamNameById.get(row.team_id) ?? null) : null;
        return {
          id: row.id,
          title: row.title?.trim() || "Değerlendirme dönemi",
          source,
          sprintName:
            row.sprint_id !== null ? (sprintNameById.get(row.sprint_id) ?? null) : null,
          // Shared inventory periods store a single period.team_id; show the member's own squad.
          teamName: isInventorySource(source)
            ? (participantSquadName ?? periodTeamName)
            : periodTeamName,
          resultStatus: row.result_status,
          startsAt: row.starts_at,
          publishedAt: row.published_at,
        };
      });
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

    async fetchInventorySections(id) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("deg360")
        .rpc("get_inventory_section_progress", { p_participant_id: id });
      if (error) {
        throw new Error(`Could not read inventory section progress: ${error.message}`);
      }
      const parsed = z.array(inventorySectionRowSchema).parse(data ?? []);
      return parsed
        .filter((row) => row.participant_id === id)
        .map((row) => ({
          section: row.section,
          sectionPosition: row.section_position,
          baselinePeriodId: row.baseline_period_id,
          endPeriodId: row.end_period_id,
          baselineScore: row.baseline_score,
          endScore: row.end_score,
        }));
    },
  });
}
