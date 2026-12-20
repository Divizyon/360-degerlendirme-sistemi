// Reads period assignment list data from Supabase (US 1.3.1 AC7).
// Kept thin: the rules live in load-period-assignments.ts; this file only
// connects them to the server client (the user's session, so RLS applies).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import {
  loadPeriodAssignments,
  type LoadPeriodAssignmentsDeps,
  type LoadPeriodAssignmentsOptions,
  type PeriodAssignmentsPageData,
  toRawPeriodAssignmentRow,
} from "./load-period-assignments";
import { toPeriodAuthorization } from "./period-access";
import {
  createLazyClient,
  DatabaseError,
  queryActiveProgramTeamUserIds,
} from "./supabase-deps";

export async function getPeriodAssignmentsData(
  periodId: string,
  relationFilter: unknown,
  options?: LoadPeriodAssignmentsOptions,
): Promise<ActionResult<PeriodAssignmentsPageData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();
  return loadPeriodAssignments(periodId, relationFilter, createSupabaseDeps(), options);
}

function createSupabaseDeps(): LoadPeriodAssignmentsDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requireRole(["program_ekibi"], { supabase: await supabase() }),
      );
    },

    async getPeriod(periodId) {
      const client = await supabase();
      const { data, error } = await client
        .schema("deg360")
        .from("periods")
        .select(
          "id, source, title, status, result_status, ends_at, team_id, sprint_id, peer_count, assignment_rater_types",
        )
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (!data) return null;

      const [teamName, sprintName] = await Promise.all([
        data.team_id !== null ? querySquadName(client, data.team_id) : Promise.resolve(null),
        data.sprint_id !== null ? querySprintName(client, data.sprint_id) : Promise.resolve(null),
      ]);

      return {
        id: data.id,
        source: data.source,
        title: data.title,
        status: data.status,
        resultStatus: data.result_status,
        endsAt: data.ends_at,
        teamId: data.team_id,
        teamName,
        sprintName,
        peerCount: data.peer_count,
        assignmentRaterTypes: data.assignment_rater_types,
      };
    },

    async listAssignments(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select(
          "id, rater_id, ratee_id, rater_type, status, removed_at, first_opened_at, completed_at",
        )
        .eq("period_id", periodId)
        .is("removed_at", null);
      if (error) throw new DatabaseError(error);

      return data.flatMap((row) => toRawPeriodAssignmentRow(row) ?? []);
    },

    async listUsersByIds(userIds) {
      if (userIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", [...userIds]);
      if (error) throw new DatabaseError(error);

      return data.map((row) => ({
        id: row.id,
        name: row.name,
        surname: row.surname,
      }));
    },

    async listActiveUsers() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .eq("is_active", true);
      if (error) throw new DatabaseError(error);

      return data.map((row) => ({
        id: row.id,
        name: row.name,
        surname: row.surname,
      }));
    },

    listProgramTeamUserIds: async () =>
      queryActiveProgramTeamUserIds(await supabase()),

    async countTeamMembers(teamId) {
      const { count, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("user_id", { count: "exact", head: true })
        .eq("squad_id", teamId)
        .eq("member_role", "uye")
        .is("left_on", null);
      if (error) throw new DatabaseError(error);
      return count ?? 0;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[getPeriodAssignmentsData]", error);
    },
  };
}

async function querySquadName(
  client: Awaited<ReturnType<ReturnType<typeof createLazyClient>>>,
  teamId: number,
): Promise<string | null> {
  const { data, error } = await client
    .schema("ortak")
    .from("squads")
    .select("name")
    .eq("id", teamId)
    .maybeSingle();
  if (error) throw new DatabaseError(error);
  return data?.name ?? null;
}

async function querySprintName(
  client: Awaited<ReturnType<ReturnType<typeof createLazyClient>>>,
  sprintId: number,
): Promise<string | null> {
  const { data, error } = await client
    .schema("ortak")
    .from("sprints")
    .select("name")
    .eq("id", sprintId)
    .maybeSingle();
  if (error) throw new DatabaseError(error);
  return data?.name ?? null;
}
