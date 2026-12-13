"use server";

// Seviye ayarları Server Action'ı (US 5.2.2, CU-z8r3feb5yk).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { saveLevelSettings, type SaveLevelSettingsResult } from "./level-settings-save";
import {
  applyLevelSettingsDiff,
  check,
  hasPeriodComputedResults,
  lazyClient,
  listPeriodScoreLevels,
  logTo,
} from "./level-settings-supabase-deps";

export async function saveLevelSettingsAction(
  periodId: string,
  input: unknown,
): Promise<ActionResult<SaveLevelSettingsResult>> {
  const supabase = lazyClient();

  const result = await saveLevelSettings(periodId, input, {
    authorize: async (rawPeriodId) =>
      requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "save_score_levels", periodId: rawPeriodId },
      }),

    async getPeriod(id) {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          .select("status, result_status")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async listScoreLevels(id) {
      return listPeriodScoreLevels(await supabase(), id);
    },

    async applyDiff(id, diff) {
      await applyLevelSettingsDiff(await supabase(), id, diff);
    },

    async hasComputedResults(id) {
      return hasPeriodComputedResults(await supabase(), id);
    },

    logError: logTo("saveLevelSettingsAction"),
  });

  if (result.ok) revalidatePath(`/donemler/${periodId}/seviyeler`);
  return result;
}
