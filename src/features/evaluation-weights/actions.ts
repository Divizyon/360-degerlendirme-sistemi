"use server";

// Ağırlık Server Action'ı (US 1.2.3, T1.2.3-02). İnce tutulur: kurallar save-weights.ts'de.
import "server-only";

import { revalidatePath } from "next/cache";

import { recalculatePeriodResults } from "@/features/results/recalculate-results";
import { recalculateResultsDeps } from "@/features/results/recalculate-results-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { saveWeights, type WeightsSaveSummary } from "./save-weights";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function saveWeightsAction(periodId: string, input: unknown): Promise<ActionResult<WeightsSaveSummary>> {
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
      check(await db.from("period_type_weights").upsert(rows, { onConflict: "period_id,evaluation_type" }));
      const keep = rows.map((row) => row.evaluation_type);
      check(
        await db
          .from("period_type_weights")
          .delete()
          .eq("period_id", id)
          .not("evaluation_type", "in", `(${keep.join(",")})`),
      );
    },

    // rev25b: same path as a correction (US 3.1.4); it checks its own permission and the period.
    recalculate: (id) => recalculatePeriodResults(id, recalculateResultsDeps()),

    logError: logTo("saveWeightsAction"),
  });

  if (result.ok) {
    revalidatePath(`/donemler/${periodId}/agirliklar`);
    if (result.data.recalculation === "done") revalidatePath(`/donemler/${periodId}/sonuclar`);
  }
  return result;
}
