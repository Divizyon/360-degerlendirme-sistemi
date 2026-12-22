// Server-only Supabase query adapter for sprint-independent evaluations
// (deg360.periods where sprint_id IS NULL) on /ilerleme.
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadStandaloneCompletion,
  type StandaloneAssignmentRow,
  type StandaloneCompletionData,
  type StandaloneDetailLookups,
  type StandalonePeriodRaw,
} from "./standalone-completion";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getStandaloneCompletion(
  requestedIterationId?: string,
  requestedDetailPeriodId?: string,
): Promise<ActionResult<StandaloneCompletionData>> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadStandaloneCompletion(
    requestedIterationId,
    {
      async authorize() {
        const auth = await requireRole(["program_ekibi"], {
          supabase: await getSupabase(),
          audit: { resource: "completion_page", periodId: requestedDetailPeriodId },
        });
        return auth.ok ? { ok: true } : { ok: false, message: auth.message };
      },

      async fetchIterations() {
        const supabase = await getSupabase();
        const { data, error } = await supabase
          .schema("ortak")
          .from("iterations")
          .select("id, name, starts_on, ends_on")
          .order("starts_on", { ascending: false })
          .order("id", { ascending: false });
        if (error) {
          throw new Error(`Could not read iterations: ${error.message}`);
        }
        return (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          startsOn: row.starts_on,
          endsOn: row.ends_on,
        }));
      },

      async fetchStandalonePeriods(): Promise<StandalonePeriodRaw[]> {
        const supabase = await getSupabase();
        const rows = await fetchAllPages(async (from, to) => {
          const { data, error } = await supabase
            .schema("deg360")
            .from("periods")
            .select(
              "id, iteration_id, title, status, source, starts_at, ends_at, assignment_rater_types",
            )
            .is("sprint_id", null)
            .neq("status", "draft")
            .order("starts_at", { ascending: false })
            .order("id")
            .range(from, to);
          if (error) {
            throw new Error(`Could not read standalone periods: ${error.message}`);
          }
          return data ?? [];
        });

        return rows.map((row) => ({
          id: row.id,
          iterationId: row.iteration_id,
          title: row.title,
          status: row.status,
          source: row.source,
          startsAt: row.starts_at,
          endsAt: row.ends_at,
          assignmentRaterTypes: row.assignment_rater_types,
        }));
      },

      async fetchAssignmentsForPeriods(
        periodIds: readonly string[],
      ): Promise<StandaloneAssignmentRow[]> {
        if (periodIds.length === 0) return [];
        const supabase = await getSupabase();
        const rows = await fetchAllPages(async (from, to) => {
          const { data, error } = await supabase
            .schema("deg360")
            .from("assignments")
            .select(
              "period_id, rater_id, rater_team_id, status, rater_type, removed_at, last_reminded_at, completed_at",
            )
            .in("period_id", [...periodIds])
            .is("removed_at", null)
            .order("id")
            .range(from, to);
          if (error) {
            throw new Error(`Could not read standalone assignments: ${error.message}`);
          }
          return data ?? [];
        });

        return rows.map((row) => ({
          periodId: row.period_id,
          raterId: row.rater_id,
          raterTeamId: row.rater_team_id,
          status: row.status,
          raterType: row.rater_type,
          removedAt: row.removed_at,
          lastRemindedAt: row.last_reminded_at,
          completedAt: row.completed_at,
        }));
      },

      async fetchDetailLookups(
        periodId: string,
        assignments: readonly StandaloneAssignmentRow[],
      ): Promise<StandaloneDetailLookups> {
        const supabase = await getSupabase();
        const userIds = [
          ...new Set(
            assignments
              .map((row) => row.raterId)
              .filter((id): id is string => id !== null),
          ),
        ];
        const teamIds = [
          ...new Set(
            assignments
              .map((row) => row.raterTeamId)
              .filter((id): id is number => id !== null),
          ),
        ];

        const [usersResult, squadsResult, reminderRows] = await Promise.all([
          userIds.length > 0
            ? supabase
                .schema("ortak")
                .from("users")
                .select("id, name, surname")
                .in("id", userIds)
            : Promise.resolve({
                data: [] as { id: string; name: string; surname: string }[],
                error: null,
              }),
          teamIds.length > 0
            ? supabase
                .schema("ortak")
                .from("squads")
                .select("id, name")
                .in("id", teamIds)
            : Promise.resolve({
                data: [] as { id: number; name: string }[],
                error: null,
              }),
          fetchAllPages(async (from, to) => {
            const { data, error } = await supabase
              .schema("deg360")
              .from("notifications")
              .select("user_id, created_at")
              .eq("period_id", periodId)
              .eq("kind", "reminder")
              .order("id")
              .range(from, to);
            if (error) {
              throw new Error(`Could not read reminder notifications: ${error.message}`);
            }
            return data ?? [];
          }),
        ]);

        if (usersResult.error) {
          throw new Error(`Could not read users: ${usersResult.error.message}`);
        }
        if (squadsResult.error) {
          throw new Error(`Could not read squads: ${squadsResult.error.message}`);
        }

        const userNamesById = new Map<string, string>();
        for (const user of usersResult.data ?? []) {
          userNamesById.set(user.id, `${user.name} ${user.surname}`.trim());
        }

        const teamNamesById = new Map<number, string>();
        for (const squad of squadsResult.data ?? []) {
          teamNamesById.set(squad.id, squad.name);
        }

        const lastRemindedByUserId = new Map<string, string>();
        for (const notification of reminderRows) {
          const previous = lastRemindedByUserId.get(notification.user_id);
          if (
            !previous ||
            Date.parse(notification.created_at) > Date.parse(previous)
          ) {
            lastRemindedByUserId.set(notification.user_id, notification.created_at);
          }
        }

        return { userNamesById, teamNamesById, lastRemindedByUserId };
      },
    },
    requestedDetailPeriodId,
  );
}
