// Puanlama ayarları merkez sayfasının verisini Supabase'den okur.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { loadScoringSettings, type ScoringSettingsPageData } from "./load-scoring-settings";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getScoringSettingsPageData(
  periodId: string,
): Promise<ActionResult<ScoringSettingsPageData>> {
  await connection();

  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadScoringSettings(periodId, {
    authorize: async (rawPeriodId) =>
      requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "scoring_settings_page", periodId: rawPeriodId },
      }),

    async getPeriod(id) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id, title")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },

    logError: (error) => console.error("[getScoringSettingsPageData]", error),
  });
}
