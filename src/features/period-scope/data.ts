// Dönem kapsamı sayfasının verisini Supabase'den okur (CU-z8r3federh). Kurallar load-period-scope.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission } from "@/lib/auth/guard";
import { APP_ID } from "@/lib/auth/roles";

import { loadPeriodScope, type PeriodScopePageData } from "./load-period-scope";
import { PERIOD_SCOPE_RESOURCE } from "./rules";
import { authorizeScope, check, lazyClient, logTo } from "./supabase-deps";

const PARTICIPANT_ROLE = "katilimci";
const USER_QUERY_CHUNK = 100;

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
      // Yalnızca ad ve durum okunur; e-posta ve diğer alanlar sayfaya taşınmaz.
      // Kimlikler parça parça sorulur: kalabalık kapsamda tek sorgunun adresi sınırı aşar.
      const db = await ortak();
      const rows: unknown[] = [];
      for (let start = 0; start < ids.length; start += USER_QUERY_CHUNK) {
        const chunk = ids.slice(start, start + USER_QUERY_CHUNK);
        rows.push(...(check(await db.from("users").select("id, name, surname, is_active").in("id", chunk)) ?? []));
      }
      return rows;
    },

    async listParticipantRoleRows() {
      // Rol satırına kişi gömülür: kimlik listesini adrese yazan ikinci bir sorgu gerekmez
      // (baseline-inventory-import/load-context.ts ile aynı kalıp).
      const rows = check(
        await (await ortak())
          .from("user_roles")
          .select("expires_at, roles!inner(key, app_id), users!user_id(id, name, surname, is_active)")
          .eq("roles.key", PARTICIPANT_ROLE)
          .eq("roles.app_id", APP_ID),
      );
      return (rows ?? []).flatMap((row) => {
        // Üretilen tipler gömülü kişiyi dizi sanıyor; PostgREST tek kişiyi nesne olarak verir.
        const user = Array.isArray(row.users) ? (row.users[0] ?? null) : row.users;
        if (!user) return [];
        return [
          { userId: user.id, expiresAt: row.expires_at, name: user.name, surname: user.surname, isActive: user.is_active },
        ];
      });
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
