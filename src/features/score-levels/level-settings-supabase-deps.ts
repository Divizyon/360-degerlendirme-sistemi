// Puan seviyeleri işlerinin ortak Supabase yardımcıları. Normal sunucu client'ı kullanılır; RLS geçerlidir.
import "server-only";

import { createClient } from "@/lib/supabase/server";

import { buildSaveScoreLevelsArgs, type LevelSettingsDiff } from "./level-settings-rules";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

export function logTo(label: string) {
  return (error: unknown) => console.error(`[${label}]`, error);
}

export async function listPeriodScoreLevels(client: SupabaseServerClient, periodId: string) {
  return check(
    await client
      .schema("deg360")
      .from("score_levels")
      .select("id, label, min_score, max_score, rater_type")
      .eq("period_id", periodId),
  );
}

export async function hasPeriodComputedResults(client: SupabaseServerClient, periodId: string): Promise<boolean> {
  const db = client.schema("deg360");
  for (const table of ["period_results", "participant_type_scores", "participant_results"] as const) {
    const rows = check(await db.from(table).select("period_id").eq("period_id", periodId).limit(1));
    if (rows && rows.length > 0) return true;
  }
  return false;
}

export async function applyLevelSettingsDiff(
  client: SupabaseServerClient,
  periodId: string,
  diff: LevelSettingsDiff,
): Promise<void> {
  if (diff.toDeleteIds.length === 0 && diff.toUpdate.length === 0 && diff.toInsert.length === 0) {
    return;
  }
  check(await client.schema("deg360").rpc("save_score_levels", buildSaveScoreLevelsArgs(periodId, diff)));
}
