// "Sonuçlarım" ekranındaki yayın bildirimlerini Supabase'den okur (CU-z8r3fedfq7).
// Kurallar result-notifications.ts'dedir.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import type { MyResultPeriodListItem } from "./load-my-results";
import { loadResultNotifications, type ResultNotificationItem } from "./result-notifications";
import { check, lazyClient, logTo } from "./supabase-deps";

export async function getMyResultNotifications(
  periods: readonly MyResultPeriodListItem[],
): Promise<ActionResult<ResultNotificationItem[]>> {
  // Kişiye özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();
  const supabase = lazyClient();

  return loadResultNotifications(periods, {
    async authorize() {
      const auth = await requireRole(["katilimci", "mentor", "program_ekibi"], { supabase: await supabase() });
      return auth.ok ? { ok: true, userId: auth.user.id } : { ok: false, message: auth.message };
    },

    async listNotifications(userId, periodIds) {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("notifications")
          .select("id, user_id, period_id, created_at")
          .eq("user_id", userId)
          .eq("kind", "results_published")
          .in("period_id", periodIds)
          .order("created_at", { ascending: false })
          .limit(10),
      );
    },

    logError: logTo("getMyResultNotifications"),
  });
}
