// Server-only Supabase adapter for /katilimcilar directory. No score queries.
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  EXCLUDED_DIRECTORY_ROLE_KEYS,
  loadParticipantDirectory,
  type DirectorySearchParams,
  type ParticipantDirectoryData,
} from "./directory";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getParticipantDirectoryData(
  params: DirectorySearchParams,
): Promise<ActionResult<ParticipantDirectoryData>> {
  await connection();

  let clientPromise: Promise<SupabaseServerClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadParticipantDirectory(params, {
    async authorize() {
      const auth = await requireRole(["program_ekibi", "direktor"], {
        supabase: await getSupabase(),
        audit: { resource: "participants_page" },
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return {
        ok: true,
        role: auth.user.role === "direktor" ? "direktor" : "program_ekibi",
      };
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

    async fetchPeriods() {
      const supabase = await getSupabase();
      const rows = await fetchAllPages(async (from, to) => {
        const { data, error } = await supabase
          .schema("deg360")
          .from("periods")
          .select("id, iteration_id, sprint_id, team_id, status")
          .order("id")
          .range(from, to);
        if (error) throw new Error(`Could not read periods: ${error.message}`);
        return data ?? [];
      });
      return rows.map((row) => ({
        id: row.id,
        iterationId: row.iteration_id,
        sprintId: row.sprint_id,
        teamId: row.team_id,
        status: row.status,
      }));
    },

    async fetchSprints(sprintIds) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("sprints")
        .select("id, name, starts_on")
        .in("id", [...sprintIds]);
      if (error) throw new Error(`Could not read sprints: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
      }));
    },

    async fetchParticipantLinks(periodIds, role) {
      const supabase = await getSupabase();
      if (role === "direktor") {
        // Director lacks period_participants:read under RLS; read distinct participant IDs only (no scores).
        const rows = await fetchAllPages(async (from, to) => {
          const { data, error } = await supabase
            .schema("deg360")
            .from("participant_results")
            .select("period_id, participant_id")
            .in("period_id", [...periodIds])
            .order("id")
            .range(from, to);
          if (error) {
            throw new Error(`Could not read period participants: ${error.message}`);
          }
          return data ?? [];
        });
        return rows.map((row) => ({
          periodId: row.period_id,
          participantId: row.participant_id,
        }));
      }

      const rows = await fetchAllPages(async (from, to) => {
        const { data, error } = await supabase
          .schema("deg360")
          .from("period_participants")
          .select("period_id, participant_id")
          .in("period_id", [...periodIds])
          .is("removed_at", null)
          .order("id")
          .range(from, to);
        if (error) {
          throw new Error(`Could not read period participants: ${error.message}`);
        }
        return data ?? [];
      });
      return rows.map((row) => ({
        periodId: row.period_id,
        participantId: row.participant_id,
      }));
    },

    async fetchUsers(userIds) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", [...userIds]);
      if (error) throw new Error(`Could not read users: ${error.message}`);
      return data ?? [];
    },

    async fetchTeams(teamIds) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("squads")
        .select("id, name")
        .in("id", [...teamIds]);
      if (error) throw new Error(`Could not read squads: ${error.message}`);
      return data ?? [];
    },

    async fetchSquadMembers(userIds) {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .schema("ortak")
        .from("squad_members")
        .select("user_id, squad_id, member_role")
        .in("user_id", [...userIds])
        .is("left_on", null);
      if (error) throw new Error(`Could not read squad members: ${error.message}`);
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        squadId: row.squad_id,
        memberRole: row.member_role,
      }));
    },

    async fetchExcludedRoleUserIds(userIds) {
      const supabase = await getSupabase();
      const ortak = supabase.schema("ortak");
      const [rolesResult, userRolesResult] = await Promise.all([
        ortak.from("roles").select("id, key"),
        ortak
          .from("user_roles")
          .select("user_id, role_id")
          .in("user_id", [...userIds]),
      ]);
      if (rolesResult.error) {
        throw new Error(`Could not read roles: ${rolesResult.error.message}`);
      }
      if (userRolesResult.error) {
        throw new Error(`Could not read user roles: ${userRolesResult.error.message}`);
      }

      const excludedRoleIds = new Set(
        (rolesResult.data ?? [])
          .filter((role) => EXCLUDED_DIRECTORY_ROLE_KEYS.has(role.key))
          .map((role) => role.id),
      );

      return [
        ...new Set(
          (userRolesResult.data ?? [])
            .filter((row) => excludedRoleIds.has(row.role_id))
            .map((row) => row.user_id),
        ),
      ];
    },
  });
}
