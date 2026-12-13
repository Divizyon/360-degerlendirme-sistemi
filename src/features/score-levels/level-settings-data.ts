// Seviye ayarları sayfası verisini Supabase'den okur (US 5.2.2, CU-z8r3feb5yk).
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";
import type { ActionResult } from "@/lib/action-result";

import { type LevelSettingsPageData, loadLevelSettings } from "./level-settings-load";
import {
  check,
  hasPeriodComputedResults,
  lazyClient,
  listPeriodScoreLevels,
  logTo,
} from "./level-settings-supabase-deps";

export async function getLevelSettingsPageData(periodId: string): Promise<ActionResult<LevelSettingsPageData>> {
  await connection();

  const supabase = lazyClient();

  return loadLevelSettings(periodId, {
    authorize: async (rawPeriodId) =>
      requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "score_levels_page", periodId: rawPeriodId },
      }),

    async getPeriod(id) {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          .select("id, title, status, result_status")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async listScoreLevels(id) {
      return listPeriodScoreLevels(await supabase(), id);
    },

    async hasComputedResults(id) {
      return hasPeriodComputedResults(await supabase(), id);
    },

    logError: logTo("getLevelSettingsPageData"),
  });
}
