// Thin server-only Supabase wiring for the participant's "Sonuçlarım" pages (US 3.2.2).
// Business rules, threshold masking, identity stripping, and comment shuffling live in
// load-my-results.ts and rater-identity.ts.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { callCommentRpc } from "@/lib/comment-rpc";
import type { Role } from "@/lib/auth/roles";

import {
  loadMyPeriodResults,
  loadMyResultPeriods,
  type LoadMyPeriodResultsDeps,
  type LoadMyResultPeriodsDeps,
  type MyPeriodResultView,
  type MyResultPeriodListItem,
  type MyResultRpcRow,
  type MyResultsAuthorization,
  toMyResultPeriodRow,
  toMyResultRow,
} from "./load-my-results";
import { check, lazyClient, logTo } from "./supabase-deps";

const MY_RESULTS_ROLES: readonly Role[] = ["katilimci", "mentor", "program_ekibi"];

export async function getMyResultPeriodsData(): Promise<
  ActionResult<MyResultPeriodListItem[]>
> {
  // Per-request user data: wait for a real request outside try/catch under cacheComponents.
  await connection();
  return loadMyResultPeriods(createPeriodListDeps());
}

export async function getMyPeriodResultsData(
  periodId: string,
): Promise<ActionResult<MyPeriodResultView>> {
  // Per-request user data: wait for a real request outside try/catch under cacheComponents.
  await connection();
  return loadMyPeriodResults(periodId, createPeriodDetailDeps());
}

function createAuthorize(
  supabase: ReturnType<typeof lazyClient>,
): () => Promise<MyResultsAuthorization> {
  return async () => {
    const auth = await requireRole(MY_RESULTS_ROLES, {
      supabase: await supabase(),
    });
    if (!auth.ok) return { ok: false, message: auth.message };
    // User ID always comes from the verified session token, never from URL params.
    return { ok: true, userId: auth.user.id };
  };
}

function createPeriodListDeps(): LoadMyResultPeriodsDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return {
    authorize: createAuthorize(supabase),

    async listMyResultPeriodRows(userId) {
      // Without a period id the function returns the user's rows of every published period.
      const rows: MyResultRpcRow[] = check(await (await deg360()).rpc("get_my_results")) ?? [];
      return rows.map((row) => toMyResultPeriodRow(row, userId));
    },

    async listPublishedPeriods(periodIds) {
      return check(
        await (await deg360())
          .from("periods")
          // GEÇİCİ: round is not in src/types/database.ts yet; read with readRound.
          .select(
            "id, title, sprint_id, team_id, ends_at, published_at, status, result_status, round" as "id, title, sprint_id, team_id, ends_at, published_at, status, result_status",
          )
          .in("id", periodIds)
          .eq("result_status", "published"),
      );
    },

    async listSprints(ids) {
      return check(await (await ortak()).from("sprints").select("id, name").in("id", ids));
    },

    async listTeams(ids) {
      return check(await (await ortak()).from("squads").select("id, name").in("id", ids));
    },

    logError: logTo("getMyResultPeriodsData"),
  };
}

function createPeriodDetailDeps(): LoadMyPeriodResultsDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return {
    authorize: createAuthorize(supabase),

    async getPeriod(id) {
      return check(
        await (await deg360())
          .from("periods")
          .select("id, title, sprint_id, team_id, status, result_status, source, results_updated_at")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async listSprints(ids) {
      return check(await (await ortak()).from("sprints").select("id, name").in("id", ids));
    },

    async listTeams(ids) {
      return check(await (await ortak()).from("squads").select("id, name").in("id", ids));
    },

    async listMyParticipantResults(id, userId) {
      const rows: MyResultRpcRow[] =
        check(await (await deg360()).rpc("get_my_results", { p_period_id: id })) ?? [];
      return rows.map((row) => toMyResultRow(row, userId));
    },

    async listMyComments(id) {
      // _v3 (CU-z8r3fedk9n): same rows and anonymity as get_my_comments, plus comment_kind and competency_name.
      return check(await callCommentRpc(await supabase(), "get_my_comments_v3", { p_period_id: id }));
    },

    async listCompetencies(ids) {
      return check(
        await (await deg360())
          .from("competencies")
          .select("id, name")
          .in("id", ids),
      );
    },

    async listUsers(ids) {
      // Select strictly id, name, surname — never email or avatar_url (US 3.2.1 AC1).
      return check(
        await (await ortak())
          .from("users")
          .select("id, name, surname")
          .in("id", ids),
      );
    },

    async listTypeWeights(id) {
      // US 3.1.3 (B-19): katılımcı period_type_weights'i RLS yüzünden okuyamaz. Bu RPC yalnız öz farkı
      // etiketinin gerektirdiği akran ve mentor ağırlıklarını, yalnız yayımlanmış dönemde ve çağıranın
      // o dönemde sonucu varsa döndürür (divizyon-veri #187).
      return check(await (await deg360()).rpc("get_my_self_gap_weights", { p_period_id: id }));
    },

    logError: logTo("getMyPeriodResultsData"),
  };
}
