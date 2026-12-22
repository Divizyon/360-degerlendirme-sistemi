"use server";

// Program düzeyi seviye Server Action'ları (US 5.1.1, CU-z8r3feb5ym).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { PROGRAM_LEVEL_EDITOR_ROLES } from "./rules";
import { deleteProgramLevel, saveProgramLevel } from "./save-program-level";
import { check, lazyClient, logTo } from "./supabase-deps";

export async function saveProgramLevelAction(
  input: unknown,
): Promise<ActionResult<{ periodId: string; levelId: string }>> {
  const supabase = lazyClient();

  const result = await saveProgramLevel(input, {
    authorize: async (periodId) =>
      requireRole(PROGRAM_LEVEL_EDITOR_ROLES, {
        supabase: await supabase(),
        audit: { resource: "save_program_level", periodId },
      }),

    async upsertProgramLevel(periodId, levelId) {
      // entered_by ve entered_at veritabanı tarafından yazılır; uygulama göndermez.
      check(
        await (await supabase())
          .schema("deg360")
          .from("program_levels")
          .upsert({ period_id: periodId, level_id: levelId }, { onConflict: "period_id" }),
      );
    },

    logError: logTo("saveProgramLevelAction"),
  });

  if (result.ok) {
    revalidatePath("/program-seviyesi");
    revalidatePath("/sonuclar/ekipler");
  }
  return result;
}

export async function deleteProgramLevelAction(
  input: unknown,
): Promise<ActionResult<{ periodId: string }>> {
  const supabase = lazyClient();

  const result = await deleteProgramLevel(input, {
    authorize: async (periodId) =>
      requireRole(PROGRAM_LEVEL_EDITOR_ROLES, {
        supabase: await supabase(),
        audit: { resource: "delete_program_level", periodId },
      }),

    async deleteProgramLevel(periodId) {
      const deleted = check(
        await (await supabase())
          .schema("deg360")
          .from("program_levels")
          .delete()
          .eq("period_id", periodId)
          .select("id"),
      );
      return (deleted?.length ?? 0) > 0;
    },

    logError: logTo("deleteProgramLevelAction"),
  });

  if (result.ok) {
    revalidatePath("/program-seviyesi");
    revalidatePath("/sonuclar/ekipler");
  }
  return result;
}
