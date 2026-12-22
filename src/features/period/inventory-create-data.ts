// Reads what the "Envanter testi oluştur" wizard needs (047): the program team
// check first, then the iteration's sprints, squads, active members and the
// active sprint's inventories. Read only, with the user's session (RLS).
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

    async listActiveSquadIds() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("squad_id")
        .eq("member_role", "uye")
        .is("left_on", null);
      if (error) throw new DatabaseError(error);
      return data.map((row) => row.squad_id);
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

    async listSprintInventories(sprintId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id, source, status, team_id, assignments(id)")
        .eq("sprint_id", sprintId)
        .in("source", ["baseline_inventory", "end_inventory"])
        // One is enough to know that someone was assigned.
        .limit(1, { referencedTable: "assignments" });
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({
        id: row.id,
        source: row.source,
        status: row.status,
        teamId: row.team_id,
        hasAssignments: row.assignments.length > 0,
      }));
    },

    async readBaseline(periodIds) {
      if (periodIds.length === 0) return { questionIds: [], participantIds: [] };
      const deg360 = (await supabase()).schema("deg360");
      const [questions, assignments] = await Promise.all([
        deg360
          .from("period_questions")
          .select("inventory_question_id")
          .in("period_id", [...periodIds])
          .not("inventory_question_id", "is", null),
        deg360
          .from("assignments")
          .select("ratee_id")
          .in("period_id", [...periodIds])
          .eq("rater_type", "self")
          .is("removed_at", null),
      ]);
      if (questions.error) throw new DatabaseError(questions.error);
      if (assignments.error) throw new DatabaseError(assignments.error);
      return {
        questionIds: [
          ...new Set(questions.data.flatMap((row) => (row.inventory_question_id ? [row.inventory_question_id] : []))),
        ],
        participantIds: [...new Set(assignments.data.map((row) => row.ratee_id))],
      };
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getInventoryCreate]", error);
    },
  };
}
