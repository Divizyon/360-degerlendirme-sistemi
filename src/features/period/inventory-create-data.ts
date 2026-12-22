// Reads what the "Envanter testi oluştur" wizard needs (047): the program team
// check first, then the iteration's sprints, squads, active members and the
// inventory kinds it already has. Read only, with the user's session (RLS).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { loadInventoryCreate, type InventoryCreateData, type LoadInventoryCreateDeps } from "./inventory-create";
import { toPeriodAuthorization } from "./period-access";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function getInventoryCreate(
  requestedIterationId: number | undefined,
): Promise<ActionResult<InventoryCreateData>> {
  // Per-user data: wait for a real request (cacheComponents). The caller sits in <Suspense>.
  await connection();
  return loadInventoryCreate(createDeps(), requestedIterationId);
}

function createDeps(): LoadInventoryCreateDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(await requireRole(["program_ekibi"], { supabase: await supabase() }));
    },

    async listIterations() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("iterations")
        .select("id, name, starts_on, ends_on");
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }));
    },

    async listSprints(iterationId) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("sprints")
        .select("id, name, starts_on, ends_on")
        .eq("iteration_id", iterationId);
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }));
    },

    async listSprintSquadIds(sprintIds) {
      if (sprintIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("team_id")
        .eq("source", "system")
        .in("sprint_id", [...sprintIds]);
      if (error) throw new DatabaseError(error);
      return data.flatMap((row) => (row.team_id === null ? [] : [row.team_id]));
    },

    async listSquads(squadIds) {
      if (squadIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squads")
        .select("id, name")
        .in("id", [...squadIds]);
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({ id: row.id, name: row.name }));
    },

    async listSquadMembers(squadIds) {
      if (squadIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("squad_id, user_id")
        .eq("member_role", "uye")
        .is("left_on", null)
        .in("squad_id", [...squadIds]);
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({ squadId: row.squad_id, userId: row.user_id }));
    },

    async listUsers(ids) {
      if (ids.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", [...ids])
        .eq("is_active", true);
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({ id: row.id, name: row.name, surname: row.surname }));
    },

    async listInventorySources(iterationId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("source")
        .eq("iteration_id", iterationId)
        .in("source", ["baseline_inventory", "end_inventory"]);
      if (error) throw new DatabaseError(error);
      return data.map((row) => row.source);
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getInventoryCreate]", error);
    },
  };
}
