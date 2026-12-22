"use server";

// Program ve kişi seviye tanımlarını kaydeden Server Action'lar (Efe, 21–22 Aralık 2026).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { untyped } from "./iteration-levels-data";
import {
  ITERATION_LEVEL_EDITOR_ROLES,
  type LevelScope,
  saveIterationLevels,
  type SaveIterationLevelsResult,
} from "./iteration-levels-load";
import { lazyClient, logTo } from "./supabase-deps";

async function saveScopedLevels(scope: LevelScope, input: unknown): Promise<ActionResult<SaveIterationLevelsResult>> {
  const supabase = lazyClient();

  const result = await saveIterationLevels(scope, input, {
    authorize: async () =>
      requireRole(ITERATION_LEVEL_EDITOR_ROLES, {
        supabase: await supabase(),
        audit: { resource: "save_iteration_levels" },
      }),
    async save(args) {
      return untyped(await supabase()).rpc("save_iteration_levels", args);
    },
    logError: logTo(scope === "person" ? "savePersonLevelsAction" : "saveIterationLevelsAction"),
  });

  if (result.ok) {
    revalidatePath(scope === "person" ? "/program-seviyesi/kisi" : "/program-seviyesi");
    revalidatePath("/sonuclar/ekipler", "layout");
  }
  return result;
}

/** Program seviyesi listesi (Genel bakıştaki Program seviyesi kartı). Kapsam istemciden alınmaz. */
export async function saveIterationLevelsAction(input: unknown): Promise<ActionResult<SaveIterationLevelsResult>> {
  return saveScopedLevels("program", input);
}

/** Kişi seviyesi listesi (Kişiler sekmesi ve kişi sayfası). */
export async function savePersonLevelsAction(input: unknown): Promise<ActionResult<SaveIterationLevelsResult>> {
  return saveScopedLevels("person", input);
}
