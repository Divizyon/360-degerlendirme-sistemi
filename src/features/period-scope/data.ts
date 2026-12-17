// Dönem kapsamı sayfasının verisini Supabase'den okur (CU-z8r3federh). Kurallar load-period-scope.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission } from "@/lib/auth/guard";

import { loadPeriodScope, type PeriodScopePageData } from "./load-period-scope";
import { PERIOD_SCOPE_RESOURCE } from "./rules";
import { authorizeScope, check, lazyClient, logTo } from "./supabase-deps";

export async function getPeriodScopePageData(periodId: string): Promise<ActionResult<PeriodScopePageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir.
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return loadPeriodScope(periodId, {
    authorize: async (id) => authorizeScope(await supabase(), "read", id),
    canAdd: async () => checkPermission(PERIOD_SCOPE_RESOURCE, "create", { supabase: await supabase() }),
    canRemove: async () => checkPermission(PERIOD_SCOPE_RESOURCE, "update", { supabase: await supabase() }),

    async getPeriod(id) {
      return check(
        await (await deg360())
          .from("periods")
          .select("id, title, source, sprint_id, team_id, status, result_status")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async listScopeRows(id) {
      return check(
        await (await deg360())
          .from("period_participants")
          .select("participant_id, added_at, removed_at")
          .eq("period_id", id),
      );
    },

    async listUsers(ids) {
      if (ids !== undefined && ids.length === 0) return [];
      // Yalnızca ad ve durum okunur; e-posta ve diğer alanlar sayfaya taşınmaz.
      const query = (await ortak()).from("users").select("id, name, surname, is_active");
      return check(await (ids === undefined ? query : query.in("id", ids)));
    },

    async listCurrentMemberships() {
      return check(await (await ortak()).from("squad_members").select("user_id, squad_id").is("left_on", null));
    },

    async listTeams() {
      return check(await (await ortak()).from("squads").select("id, name"));
    },

    async listSprints() {
      return check(await (await ortak()).from("sprints").select("id, name"));
    },

    logError: logTo("getPeriodScopePageData"),
  });
}
