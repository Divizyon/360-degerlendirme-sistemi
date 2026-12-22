// Reads what the "Sprintten bağımsız değerlendirme" screen needs (045): the
// program team check first, then the iteration's sprints, squads, people,
// mentors and question counts. Read only, with the user's session client (RLS).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { rowHoldsRole } from "@/lib/auth/roles";

import type { IterationRow } from "./load-period-list";
import { toPeriodAuthorization } from "./period-access";
import {
  loadStandaloneCreate,
  type LoadStandaloneCreateDeps,
  type StandaloneCreateData,
} from "./standalone-create";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function getStandaloneCreate(
  requestedIterationId: number | undefined,
): Promise<ActionResult<StandaloneCreateData>> {
  // Per-user data: wait for a real request (cacheComponents). The caller sits in <Suspense>.
  await connection();
  return loadStandaloneCreate(createDeps(), requestedIterationId);
}

function createDeps(): LoadStandaloneCreateDeps {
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
      return data.map(
        (row): IterationRow => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }),
      );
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

    async listSprintPeriods(sprintIds) {
      if (sprintIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("sprint_id, team_id")
        .eq("source", "system")
        .in("sprint_id", [...sprintIds]);
      if (error) throw new DatabaseError(error);
      return data.flatMap((row) =>
        row.sprint_id === null || row.team_id === null ? [] : [{ sprintId: row.sprint_id, teamId: row.team_id }],
      );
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

    async listMentorIds(now) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("user_roles")
        .select("user_id, expires_at, roles(key, app_id)");
      if (error) throw new DatabaseError(error);
      const ids = new Set<string>();
      for (const row of data) {
        const role = Array.isArray(row.roles) ? (row.roles[0] ?? null) : row.roles;
        if (rowHoldsRole({ expires_at: row.expires_at, roles: role }, "mentor", now)) ids.add(row.user_id);
      }
      return [...ids];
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

    async countInventoryQuestions(iterationId) {
      const client = await supabase();
      const { data: set, error } = await client
        .schema("deg360")
        .from("inventory_question_sets")
        .select("id")
        .eq("iteration_id", iterationId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (set === null) return 0;
      const { count, error: countError } = await client
        .schema("deg360")
        .from("inventory_set_questions")
        .select("id", { count: "exact", head: true })
        .eq("set_id", set.id);
      if (countError) throw new DatabaseError(countError);
      return count ?? 0;
    },

    async countSprintQuestionsByType(sprintIds) {
      if (sprintIds.length === 0) return {};
      const client = await supabase();
      const { data: periods, error } = await client
        .schema("deg360")
        .from("periods")
        .select("id")
        .eq("source", "system")
        .in("sprint_id", [...sprintIds]);
      if (error) throw new DatabaseError(error);
      if (periods.length === 0) return {};
      const { data: questions, error: questionsError } = await client
        .schema("deg360")
        .from("period_questions")
        .select("body, rater_types")
        .is("inventory_question_id", null)
        .in(
          "period_id",
          periods.map((period) => period.id),
        );
      if (questionsError) throw new DatabaseError(questionsError);
      // The same question is copied into every squad's period: count distinct texts.
      const bodies = new Map<string, Set<string>>();
      for (const question of questions) {
        for (const raterType of question.rater_types) {
          let set = bodies.get(raterType);
          if (!set) bodies.set(raterType, (set = new Set()));
          set.add(question.body.trim());
        }
      }
      return Object.fromEntries([...bodies].map(([raterType, set]) => [raterType, set.size]));
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getStandaloneCreate]", error);
    },
  };
}
