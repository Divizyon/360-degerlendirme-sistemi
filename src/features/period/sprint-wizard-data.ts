// Supabase side of the sprint wizard's data (042 EK 1). Read only, with the
// user's session client (RLS applies). Rules: sprint-wizard-load.ts.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { toPeriodAuthorization } from "./period-access";
import { periodRound } from "./period-round-label";
import {
  loadSprintWizard,
  type LoadSprintWizardDeps,
  type SprintWizardData,
} from "./sprint-wizard-load";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getSprintWizardData(
  requestedIterationId: number | undefined,
): Promise<ActionResult<SprintWizardData>> {
  // Per-user data: wait for a real request (cacheComponents). The caller sits in <Suspense>.
  await connection();
  return loadSprintWizard(createDeps(), requestedIterationId);
}

function fail(error: { message: string }): never {
  throw new Error(error.message);
}

function createDeps(): LoadSprintWizardDeps {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "create", { supabase: await supabase() }),
      );
    },

    async listIterations() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("iterations")
        .select("id, name, starts_on, ends_on");
      if (error) fail(error);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
      }));
    },

    async listSprints(iterationId) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("sprints")
        .select("id, name, starts_on, ends_on")
        .eq("iteration_id", iterationId);
      if (error) fail(error);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
      }));
    },

    async listPeriods(sprintIds) {
      // GEÇİCİ: periods.round is not in src/types/database.ts yet; the select names it
      // under the typed column list and periodRound reads it (missing or bad → 1). After
      // `npm run db:types` the cast goes and round is read like the others.
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id, sprint_id, team_id, status, result_status, round" as "id, sprint_id, team_id, status, result_status")
        .eq("source", "system")
        .in("sprint_id", [...sprintIds]);
      if (error) fail(error);
      return (data ?? []).flatMap((row) =>
        row.sprint_id === null || row.team_id === null
          ? []
          : [
              {
                id: row.id,
                sprintId: row.sprint_id,
                teamId: row.team_id,
                status: row.status,
                resultStatus: row.result_status,
                round: periodRound(row as { round?: number | null }),
              },
            ],
      );
    },

    async listSquads() {
      const { data, error } = await (await supabase()).schema("ortak").from("squads").select("id, name");
      if (error) fail(error);
      return (data ?? []).map((row) => ({ id: row.id, name: row.name }));
    },

    async listActiveMembers() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("squad_id, user_id, member_role")
        .in("member_role", ["uye", "mentor"])
        .is("left_on", null);
      if (error) fail(error);
      return (data ?? []).map((row) => ({
        squadId: row.squad_id,
        userId: row.user_id,
        memberRole: row.member_role,
      }));
    },

    async listLeadAndMentorRaters(periodIds) {
      // `lead` is a local prototype value (task 028), not in the generated enum
      // type, so the filter is written as text.
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("period_id, rater_type, rater_id")
        .in("period_id", [...periodIds])
        .filter("rater_type", "in", "(mentor,lead)")
        .is("removed_at", null);
      if (error) fail(error);
      return (data ?? []).flatMap((row) =>
        row.rater_id === null
          ? []
          : [{ periodId: row.period_id, raterType: String(row.rater_type), raterId: row.rater_id }],
      );
    },

    async listUsers(userIds) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", [...userIds]);
      if (error) fail(error);
      return (data ?? []).map((row) => ({ id: row.id, name: row.name, surname: row.surname }));
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getSprintWizardData]", error);
    },
  };
}
