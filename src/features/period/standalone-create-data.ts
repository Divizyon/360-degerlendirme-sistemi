// Reads what the "Sprintten bağımsız değerlendirme" screen needs (045): the
// program team check first, then the iteration's sprints, squads, people,
// mentors and question counts. Read only, with the user's session client (RLS).
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { rowHoldsRole } from "@/lib/auth/roles";

import type { IterationRow } from "./load-period-list";
import { toPeriodAuthorization } from "./period-access";
import { periodRound } from "./period-round-label";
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
      // GEÇİCİ: periods.round is not in src/types/database.ts yet; read like the sprint
      // wizard (sprint-wizard-data.ts): named under the typed column list, periodRound
      // reads it (missing or bad → 1). After `npm run db:types` the cast goes.
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("sprint_id, team_id, status, round" as "sprint_id, team_id, status")
        .eq("source", "system")
        .in("sprint_id", [...sprintIds]);
      if (error) throw new DatabaseError(error);
      return data.flatMap((row) =>
        row.sprint_id === null || row.team_id === null
          ? []
          : [
              {
                sprintId: row.sprint_id,
                teamId: row.team_id,
                status: row.status,
                round: periodRound(row as { round?: number | null }),
              },
            ],
      );
    },

    async listSquads() {
      // Every squad, like the sprint wizard: the sprint's own squad is found by name (068).
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squads")
        .select("id, name");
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

    async listInventoryQuestionTypes(iterationId) {
      const client = await supabase();
      const { data: set, error } = await client
        .schema("deg360")
        .from("inventory_question_sets")
        .select("id")
        .eq("iteration_id", iterationId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (set === null) return [];
      // Page by page: PostgREST cuts a request at 1000 rows without an error.
      const rows = await fetchAllPages(async (from, to) => {
        const { data, error: rowsError } = await client
          .schema("deg360")
          .from("inventory_set_questions")
          .select("question_type")
          .eq("set_id", set.id)
          .order("id")
          .range(from, to);
        if (rowsError) throw new DatabaseError(rowsError);
        return data;
      });
      return [...new Set(rows.map((row) => row.question_type))];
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

    async readFormSources(sprintIds) {
      const client = await supabase();
      // Every list page by page: PostgREST cuts a request at 1000 rows without an error.
      const [periodRows, bankRows] = await Promise.all([
        sprintIds.length === 0
          ? Promise.resolve([])
          : fetchAllPages(async (from, to) => {
              const { data, error } = await client
                .schema("deg360")
                .from("periods")
                .select("id")
                .eq("source", "system")
                .in("sprint_id", [...sprintIds])
                .order("id")
                .range(from, to);
              if (error) throw new DatabaseError(error);
              return data;
            }),
        fetchAllPages(async (from, to) => {
          const { data, error } = await client
            .schema("deg360")
            .from("question_bank")
            .select("id, body, rater_types, question_type")
            .is("archived_at", null)
            .order("created_at")
            .order("id")
            .range(from, to);
          if (error) throw new DatabaseError(error);
          return data;
        }),
      ]);
      const periodIds = periodRows.map((row) => row.id);
      const questionRows =
        periodIds.length === 0
          ? []
          : await fetchAllPages(async (from, to) => {
              const { data, error } = await client
                .schema("deg360")
                .from("period_questions")
                .select("period_id, rater_types, bank_question_id, question_type")
                .is("inventory_question_id", null)
                .in("period_id", periodIds)
                .order("position")
                .order("id")
                .range(from, to);
              if (error) throw new DatabaseError(error);
              return data;
            });
      return {
        periodQuestions: questionRows.map((row) => ({
          periodId: row.period_id,
          raterTypes: row.rater_types,
          bankQuestionId: row.bank_question_id,
          questionType: row.question_type,
        })),
        bankQuestions: bankRows.map((row) => ({
          id: row.id,
          body: row.body,
          raterTypes: row.rater_types,
          questionType: row.question_type,
        })),
      };
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getStandaloneCreate]", error);
    },
  };
}
