// Program (iterasyon) seviye tanımlarını Supabase'den okur (Efe, 21 Aralık 2026). Normal sunucu client'ı; RLS geçerlidir.
// GEÇİCİ: deg360.iteration_levels ve save_iteration_levels src/types/database.ts'de henüz yok (veri PR'ı bekliyor).
// Tipler üretilince untyped() kalkar ve normal .schema("deg360").from(...)/.rpc(...) kullanılır.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { istanbulDate } from "@/lib/import/participant-teams";

import {
  ITERATION_LEVEL_READER_ROLES,
  type IterationLevelsPageData,
  type LevelScope,
  loadIterationLevelsPage,
  parseLevelRows,
  type StoredIterationLevel,
} from "./iteration-levels-load";
import { check, lazyClient, logTo } from "./supabase-deps";

type DbResponse = { data: unknown; error: { message: string; code?: string } | null };

type EqChain = PromiseLike<DbResponse> & { eq(column: string, value: unknown): EqChain };

type UntypedDeg360 = {
  from(table: string): {
    select(columns: string): { eq(column: string, value: unknown): EqChain };
  };
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<DbResponse>;
};

export function untyped(supabase: ServerClient): UntypedDeg360 {
  return supabase.schema("deg360") as unknown as UntypedDeg360;
}

export const LEVEL_COLUMNS = "id, label, min_score, max_score, position, updated_at";

function selectLevels(supabase: ServerClient, iterationId: number, scope: LevelScope) {
  return untyped(supabase).from("iteration_levels").select(LEVEL_COLUMNS).eq("iteration_id", iterationId).eq("scope", scope);
}

export async function getIterationLevelsPageData(
  iterationParam: number | null,
  scope: LevelScope,
): Promise<ActionResult<IterationLevelsPageData>> {
  await connection();
  const supabase = lazyClient();

  return loadIterationLevelsPage(iterationParam, scope, {
    authorize: async () =>
      requireRole(ITERATION_LEVEL_READER_ROLES, {
        supabase: await supabase(),
        audit: { resource: "iteration_levels_page" },
      }),
    async listIterations() {
      return check(await (await supabase()).schema("ortak").from("iterations").select("id, name, starts_on, ends_on"));
    },
    async listLevels(iterationId, levelScope) {
      return check(await selectLevels(await supabase(), iterationId, levelScope));
    },
    today: () => istanbulDate(new Date()),
    logError: logTo("getIterationLevelsPageData"),
  });
}

/**
 * Sonuçlar sayfası için yalnız seviye listesi: program kapsamı Program seviyesi kartında, kişi kapsamı kişi bazlı yerlerde. Erişim sayfanın kendi kontrolünden ve RLS'ten gelir
 * (izni olmayan boş liste görür). Hata kartı bozmasın diye null döner ve günlüğe yazılır.
 */
export async function listIterationLevelsForCard(
  iterationId: number,
  scope: LevelScope,
): Promise<StoredIterationLevel[] | null> {
  try {
    const supabase = lazyClient();
    const raw = check(await selectLevels(await supabase(), iterationId, scope));
    return parseLevelRows(raw).levels;
  } catch (error) {
    logTo("listIterationLevelsForCard")(error);
    return null;
  }
}
