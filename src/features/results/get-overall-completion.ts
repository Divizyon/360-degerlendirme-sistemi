// Server-only Supabase query adapter for program-wide evaluation completion
// and team-grouped participant completion by relation (US 3.4.1, US 3.4.4, US 8.2.2).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadOverallCompletion,
  type CompletionAssignmentRow,
  type DbAssignmentStatus,
  type DbPeriodStatus,
  type OverallCompletionData,
  type PeriodCompletionSnapshot,
  type RawPeriodRow,
} from "./completion";
import { loadIterationCompletion, type LoadIterationCompletionOptions } from "./iteration-completion";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getOverallCompletion(
  requestedPeriodId?: string,
): Promise<ActionResult<OverallCompletionData>> {
  // Always read fresh data per request so newly submitted forms update rates and lists immediately (AC3).
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadOverallCompletion(requestedPeriodId, {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await getSupabase(),
        audit: { resource: "completion_page", periodId: requestedPeriodId },
      });
      return auth.ok ? { ok: true } : { ok: false, message: auth.message };
    },

    async fetchPeriods(): Promise<RawPeriodRow[]> {
      const supabase = await getSupabase();
      // Supabase returns at most 1000 rows per request and cuts the rest
      // silently, so every list that can grow is read page by page.
      const data = await fetchAllPages(async (from, to) => {
        const { data: page, error } = await supabase
          .schema("deg360")
          .from("periods")
          .select("id, title, status, starts_at, ends_at")
          .neq("status", "draft")
          .order("starts_at", { ascending: false })
          .order("id")
          .range(from, to);
        if (error) {
          throw new Error(`Could not read periods: ${error.message}`);
        }
        return page ?? [];
      });

      return data.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status as DbPeriodStatus,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      }));
    },

    fetchPeriodCompletionSnapshot: async (periodId) =>
      fetchPeriodCompletionSnapshot(await getSupabase(), periodId),
  });
}

/**
 * 049 (EK 1): the program periods (ortak.iterations) and the summed completion of
 * every non-draft evaluation in the selected one, for /genel-bakis and /ilerleme.
 * `requestedIterationId` is the `?donem=` value. Same role check and audit as
 * getOverallCompletion; reads only, with the signed-in user's client (RLS).
 */
export async function getIterationCompletion(
  requestedIterationId?: string,
  options?: LoadIterationCompletionOptions,
): Promise<ActionResult<OverallCompletionData>> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadIterationCompletion(requestedIterationId, {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await getSupabase(),
        audit: { resource: "completion_page" },
      });
      return auth.ok ? { ok: true } : { ok: false, message: auth.message };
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

    async fetchSprints() {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("sprints")
        .select("id, name, iteration_id, starts_on");
      if (error) throw new Error(`Could not read sprints: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        iterationId: row.iteration_id,
        startsOn: row.starts_on,
      }));
    },

    async fetchPeriods() {
      const supabase = await getSupabase();
      const data = await fetchAllPages(async (from, to) => {
        const { data: page, error } = await supabase
          .schema("deg360")
          .from("periods")
          .select("id, iteration_id, sprint_id, team_id, status, starts_at, ends_at")
          .neq("status", "draft")
          .order("starts_at", { ascending: false })
          .order("id")
          .range(from, to);
        if (error) throw new Error(`Could not read periods: ${error.message}`);
        return page ?? [];
      });
      return data.map((row) => ({
        id: row.id,
        iterationId: row.iteration_id,
        sprintId: row.sprint_id,
        teamId: row.team_id,
        status: row.status as DbPeriodStatus,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      }));
    },

    fetchPeriodCompletionSnapshot: async (periodId) =>
      fetchPeriodCompletionSnapshot(await getSupabase(), periodId),
  }, options);
}

/** One period's tasks, team and person names, and last reminders (US 3.4.1–3.4.4). */
async function fetchPeriodCompletionSnapshot(
  supabase: SupabaseServerClient,
  periodId: string,
): Promise<PeriodCompletionSnapshot> {
  const assignmentRows = await fetchAllPages(async (from, to) => {
    const { data, error } = await supabase
      .schema("deg360")
      .from("assignments")
      .select("rater_id, rater_team_id, status, rater_type, removed_at, last_reminded_at, completed_at")
      .eq("period_id", periodId)
      .is("removed_at", null)
      .order("id")
      .range(from, to);
    if (error) {
      throw new Error(`Could not read period assignments: ${error.message}`);
    }
    return data ?? [];
  });

  const assignments: CompletionAssignmentRow[] = assignmentRows.map(
    (row) => ({
      raterId: row.rater_id,
      raterTeamId: row.rater_team_id,
      status: row.status as DbAssignmentStatus,
      raterType: row.rater_type,
      removedAt: row.removed_at,
      lastRemindedAt: row.last_reminded_at,
      completedAt: row.completed_at,
    }),
  );

  const userIds = [
    ...new Set(
      assignments
        .map((row) => row.raterId)
        .filter((id): id is string => id !== null),
    ),
  ];

  // Fetch all squads so teams with zero assignments in this period still
  // appear with "Atama yok" (US 3.4.2 AC3).
  const [squadsResult, usersResult, reminderRows] = await Promise.all([
    supabase.schema("ortak").from("squads").select("id, name"),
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

  if (squadsResult.error) {
    throw new Error(`Could not read squads: ${squadsResult.error.message}`);
  }
  if (usersResult.error) {
    throw new Error(`Could not read users: ${usersResult.error.message}`);
  }

  const teamNamesById = new Map<number, string>();
  for (const squad of squadsResult.data ?? []) {
    teamNamesById.set(squad.id, squad.name);
  }

  const userNamesById = new Map<string, string>();
  for (const user of usersResult.data ?? []) {
    userNamesById.set(user.id, `${user.name} ${user.surname}`.trim());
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

  return { assignments, teamNamesById, userNamesById, lastRemindedByUserId };
}
