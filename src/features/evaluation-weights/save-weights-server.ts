// Ağırlık kaydetmenin sunucu bağlantıları (US 1.2.3, T1.2.3-02). İnce tutulur: kurallar save-weights.ts'de.
// Server Action değildir: Server Action app/donemler/[periodId]/agirliklar/actions.ts'te. Sonuç yeniden hesabı
// (results özelliği) oradan `recalculate` olarak verilir; bu özellik başka özelliğin veritabanı kodunu import etmez.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { saveWeights, type SaveWeightsDeps, type WeightsSaveSummary } from "./save-weights";
import { type InventoryOptions, inventoryPeriodRowsSchema, toInventoryOptions } from "./inventory-sources";
import { check, lazyClient, listInventoryPeriods, logTo, sessionDeps, type UntypedWeights } from "./supabase-deps";

/** Ağırlıkları kaydeder; `recalculate` kapalı ve hesaplanmış dönemde sonuçları yeniden hesaplar. */
export async function saveWeightsWithRecalculation(
  periodId: string,
  input: unknown,
  recalculate: NonNullable<SaveWeightsDeps["recalculate"]>,
): Promise<ActionResult<WeightsSaveSummary>> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  const result = await saveWeights(periodId, input, {
    getUserId: session.getUserId,
    async canEditWeights() {
      const client = await supabase();
      for (const action of ["create", "update", "delete"] as const) {
        if (!(await requirePermission("period_type_weights", action, { supabase: client })).ok) {
          return false;
        }
      }
      return true;
    },

    async getPeriodResultStatus(id) {
      const row = check(await (await deg360()).from("periods").select("result_status").eq("id", id).maybeSingle());
      return row ? { resultStatus: row.result_status } : null;
    },

    async replaceWeights(id, rows) {
      // Önce yazılır, sonra listede olmayanlar silinir: arada dönem ağırlıksız kalmaz.
      const db = await deg360();
      // source_period_id (REV27) is not in the generated types yet: untyped upsert.
      check(await (db as unknown as UntypedWeights).from("period_type_weights").upsert(rows, { onConflict: "period_id,evaluation_type" }));
      const keep = rows.map((row) => row.evaluation_type);
      check(
        await db
          .from("period_type_weights")
          .delete()
          .eq("period_id", id)
          .not("evaluation_type", "in", `(${keep.join(",")})`),
      );
    },

    async listInventoryOptions(id): Promise<InventoryOptions> {
      const db = await deg360();
      const period = check(await db.from("periods").select("team_id").eq("id", id).maybeSingle());
      if (!period?.team_id) return { baseline_inventory: [], end_inventory: [] };
      return toInventoryOptions(inventoryPeriodRowsSchema.parse(await listInventoryPeriods(db, period.team_id)));
    },

    // rev25b: the results computation itself (US 3.1.2); it checks its own permission, the period
    // and the lock. Approved stays approved, published never changes (karar #93).
    recalculate,

    logError: logTo("saveWeightsAction"),
  });

  if (result.ok) {
    revalidatePath(`/donemler/${periodId}/agirliklar`);
    if (result.data.recalculation === "done") revalidatePath(`/donemler/${periodId}/sonuclar`);
  }
  return result;
}
