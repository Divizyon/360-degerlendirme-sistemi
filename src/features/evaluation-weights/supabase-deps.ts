// Ağırlık işlerinin ortak Supabase parçaları. Normal sunucu client'ı (kullanıcının oturumu);
// RLS geçerlidir (ADR-0005).
import "server-only";

import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

/** Client ilk kullanımda kurulur; kurulurken çıkan hata kural fonksiyonunda yakalanır. */
export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function sessionDeps(supabase: () => Promise<SupabaseServerClient>) {
  return {
    async getUserId() {
      const { data, error } = await (await supabase()).auth.getClaims();
      if (error || !data) return null;
      return data.claims.sub || null;
    },
  };
}

export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

type Deg360 = ReturnType<SupabaseServerClient["schema"]>;

/**
 * period_type_weights with source_period_id (REV27), not in the generated types yet
 * (database.ts is not edited by hand); callers check the rows with zod.
 */
export type UntypedWeights = {
  from(table: "period_type_weights"): {
    select(columns: string): {
      eq(column: string, value: string): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
    upsert(
      rows: readonly object[],
      options: { onConflict: string },
    ): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
  };
};

/** The team's inventory periods (program team reads periods; karar #94). */
export async function listInventoryPeriods(db: Deg360, teamId: number) {
  return check(
    await db
      .from("periods")
      .select("id, title, source, status, starts_at")
      .eq("team_id", teamId)
      .in("source", ["baseline_inventory", "end_inventory"]),
  );
}

export function logTo(label: string) {
  // Yalnızca sunucu günlüğü (ADR-0013); tarayıcıya gitmez.
  return (error: unknown) => console.error(`[${label}]`, error);
}
