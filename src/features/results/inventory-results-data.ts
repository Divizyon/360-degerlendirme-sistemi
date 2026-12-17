// Envanter sonuç ekranının Supabase bağlantısı (CU-z8r3fecdtp). İnce tutulur: kurallar inventory-results.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission } from "@/lib/auth/guard";

import { type InventoryResultsData, loadInventoryResults } from "./inventory-results";
import { hasSetQuestions, listAnsweredParticipantIds } from "./inventory-results-supabase";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getInventoryResultsPageData(
  periodId: string,
): Promise<ActionResult<InventoryResultsData | null>> {
  // Kişiye özel veri: gerçek bir istek beklenir (bkz. period-form-options.ts).
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ofPeriod = (id: string) => `baseline_period_id.eq.${id},end_period_id.eq.${id}`;

  return loadInventoryResults(periodId, {
    getUserId: sessionDeps(supabase).getUserId,
    canReadResults: async () =>
      (
        await requirePermission("participant_results", "read", {
          supabase: await supabase(),
          audit: { resource: "results_page", periodId },
        })
      ).ok,
    canApproveResults: async () => checkPermission("periods", "update", { supabase: await supabase() }),

    async getPeriod(id) {
      return check(
        await (await deg360())
          .from("periods")
          .select("id, title, source, status, result_status, approved_by, approved_at, published_at")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    hasSetQuestions: async (id) => hasSetQuestions(await supabase(), id),
    listAnsweredParticipantIds: async (id) => listAnsweredParticipantIds(await supabase(), id),

    async listSectionProgress(id) {
      return check(await (await deg360()).rpc("get_inventory_section_progress").or(ofPeriod(id)));
    },

    async listAnswerChanges(id) {
      return check(await (await deg360()).rpc("get_inventory_answer_changes").or(ofPeriod(id)));
    },

    async listUsers(ids) {
      return check(await (await supabase()).schema("ortak").from("users").select("id, name, surname").in("id", ids));
    },

    logError: logTo("getInventoryResultsPageData"),
  });
}
