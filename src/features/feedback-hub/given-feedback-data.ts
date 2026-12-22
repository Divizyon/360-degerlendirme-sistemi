// Server-only Supabase adapter for the "Verdiğim geri bildirimler" tab (evaluations given to others).
// Never queries deg360.responses; reads only the caller's own assignments metadata.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadGivenFeedback,
  type GivenFeedbackData,
  type GivenFeedbackParams,
  type RawGivenAssignmentRow,
} from "./given-feedback";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getGivenFeedbackData(
  params: GivenFeedbackParams,
): Promise<ActionResult<GivenFeedbackData>> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadGivenFeedback(params, {
    async authorize() {
      const auth = await requireRole(["mentor", "program_ekibi"], {
        supabase: await getSupabase(),
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
    },

    async fetchAssignmentsForRater(userId): Promise<RawGivenAssignmentRow[]> {
      const supabase = await getSupabase();
      const { data: assignments, error } = await supabase
        .schema("deg360")
        .from("assignments")
        .select(
          "id, rater_id, ratee_id, rater_type, status, period_id, ratee_team_id, removed_at",
        )
        .eq("rater_id", userId)
        .is("removed_at", null)
        .neq("rater_type", "self");
      if (error) throw new Error(`Could not read assignments: ${error.message}`);
      if (!assignments || assignments.length === 0) return [];

      const periodIds = [...new Set(assignments.map((row) => row.period_id))];
      const rateeIds = [...new Set(assignments.map((row) => row.ratee_id))];
      const teamIdsFromAssignments = assignments
        .map((row) => row.ratee_team_id)
        .filter((id): id is number => id !== null);

      const [periodsResult, usersResult] = await Promise.all([
        supabase
          .schema("deg360")
          .from("periods")
          .select("id, title, sprint_id, team_id, status, starts_at, ends_at")
          .in("id", periodIds)
          .eq("source", "system")
          .neq("status", "draft"),
        supabase
          .schema("ortak")
          .from("users")
          .select("id, name, surname")
          .in("id", rateeIds),
      ]);

      if (periodsResult.error) {
        throw new Error(`Could not read periods: ${periodsResult.error.message}`);
      }
      if (usersResult.error) {
        throw new Error(`Could not read users: ${usersResult.error.message}`);
      }

      const periods = periodsResult.data ?? [];
      const sprintIds = [
        ...new Set(
          periods
            .map((p) => p.sprint_id)
            .filter((id): id is number => id !== null),
        ),
      ];
      const allTeamIds = [
        ...new Set([
          ...teamIdsFromAssignments,
          ...periods
            .map((p) => p.team_id)
            .filter((id): id is number => id !== null),
        ]),
      ];

      const [sprintsResult, squadsResult] = await Promise.all([
        sprintIds.length > 0
          ? supabase
              .schema("ortak")
              .from("sprints")
              .select("id, name")
              .in("id", sprintIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
        allTeamIds.length > 0
          ? supabase
              .schema("ortak")
              .from("squads")
              .select("id, name")
              .in("id", allTeamIds)
          : Promise.resolve({ data: [] as { id: number; name: string }[], error: null }),
      ]);

      if (sprintsResult.error) {
        throw new Error(`Could not read sprints: ${sprintsResult.error.message}`);
      }
      if (squadsResult.error) {
        throw new Error(`Could not read squads: ${squadsResult.error.message}`);
      }

      const periodsById = new Map(periods.map((p) => [p.id, p]));
      const usersById = new Map(
        (usersResult.data ?? []).map((u) => [u.id, `${u.name} ${u.surname}`.trim()]),
      );
      const sprintsById = new Map(
        (sprintsResult.data ?? []).map((s) => [s.id, s.name]),
      );
      const squadsById = new Map(
        (squadsResult.data ?? []).map((s) => [s.id, s.name]),
      );

      const rows: RawGivenAssignmentRow[] = [];
      for (const a of assignments) {
        const period = periodsById.get(a.period_id);
        if (!period) continue;
        const teamId = a.ratee_team_id ?? period.team_id;
        rows.push({
          id: a.id,
          raterId: a.rater_id,
          rateeId: a.ratee_id,
          rateeName: usersById.get(a.ratee_id) ?? "Katılımcı",
          teamName: teamId !== null ? (squadsById.get(teamId) ?? null) : null,
          raterType: a.rater_type,
          status: a.status,
          removedAt: a.removed_at,
          periodId: period.id,
          periodTitle: period.title ?? "Değerlendirme dönemi",
          sprintId: period.sprint_id,
          sprintName:
            period.sprint_id !== null ? (sprintsById.get(period.sprint_id) ?? null) : null,
          periodStatus: period.status,
          periodStartsAt: period.starts_at,
          periodEndsAt: period.ends_at,
        });
      }

      return rows;
    },
  });
}
