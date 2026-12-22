"use server";

// Program (iterasyon) seviye tanımlarını kaydeden Server Action (Efe, 21 Aralık 2026).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { untyped } from "./iteration-levels-data";
import { ITERATION_LEVEL_EDITOR_ROLES, saveIterationLevels, type SaveIterationLevelsResult } from "./iteration-levels-load";
import { lazyClient, logTo } from "./supabase-deps";

export async function saveIterationLevelsAction(input: unknown): Promise<ActionResult<SaveIterationLevelsResult>> {
  const supabase = lazyClient();

  const result = await saveIterationLevels(input, {
    authorize: async () =>
      requireRole(ITERATION_LEVEL_EDITOR_ROLES, {
        supabase: await supabase(),
        audit: { resource: "save_iteration_levels" },
      }),
    async save(args) {
      return untyped(await supabase()).rpc("save_iteration_levels", args);
    },
    logError: logTo("saveIterationLevelsAction"),
  });

  if (result.ok) {
    revalidatePath("/program-seviyesi");
    revalidatePath("/sonuclar/ekipler");
  }
  return result;
}
