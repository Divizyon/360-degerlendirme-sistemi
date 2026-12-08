// Ağırlık sayfasının verisini Supabase'den okur (US 1.2.3, T1.2.3-02). Kurallar load-weights.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";

import { loadWeights, type WeightsPageData } from "./load-weights";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getWeightsPageData(periodId: string): Promise<ActionResult<WeightsPageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir.
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadWeights(periodId, {
    getUserId: session.getUserId,
    canReadWeights: () => session.hasPermission("read"),
    canEditWeights: () => session.canEditWeights(),

    async getPeriod(id) {
      return check(await (await deg360()).from("periods").select("id, title, status").eq("id", id).maybeSingle());
    },

    async listWeights(id) {
      return check(
        await (await deg360()).from("period_type_weights").select("evaluation_type, weight").eq("period_id", id),
      );
    },

    logError: logTo("getWeightsPageData"),
  });
}
