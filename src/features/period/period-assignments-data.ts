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
  type PeriodAssignmentsPageData,
} from "./load-period-assignments";
import { toPeriodAuthorization } from "./period-access";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function getPeriodAssignmentsData(
  periodId: string,
  relationFilter: unknown,
): Promise<ActionResult<PeriodAssignmentsPageData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();
  return loadPeriodAssignments(periodId, relationFilter, createSupabaseDeps());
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
        .select("id, title, status, result_status, team_id, sprint_id")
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
        title: data.title,
        status: data.status,
        resultStatus: data.result_status,
        teamId: data.team_id,
        teamName,
        sprintName,
      };
    },

    async listAssignments(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("id, rater_id, ratee_id, rater_type, status, removed_at")
        .eq("period_id", periodId)
        .is("removed_at", null);
      if (error) throw new DatabaseError(error);

      return data.map((row) => ({
        id: row.id,
        raterId: row.rater_id,
        rateeId: row.ratee_id,
        raterType: row.rater_type,
        status: row.status,
        removedAt: row.removed_at,
      }));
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

    async listProgramTeamUserIds() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("user_roles")
        .select("user_id, expires_at, roles(key)");
      if (error) throw new DatabaseError(error);

      const nowMs = Date.now();
      const ids: string[] = [];
      for (const row of data) {
        if (row.expires_at !== null && Date.parse(row.expires_at) <= nowMs) {
          continue;
        }
        const role = Array.isArray(row.roles) ? row.roles[0] : row.roles;
        if (role?.key === "program_team") {
          ids.push(row.user_id);
        }
      }
      return ids;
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
