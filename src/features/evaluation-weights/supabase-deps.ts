// Ağırlık işlerinin ortak Supabase parçaları. Normal sunucu client'ı (kullanıcının oturumu);
// RLS geçerlidir (ADR-0005).
import "server-only";

import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type Action = "create" | "read" | "update" | "delete";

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

    async hasPermission(action: Action) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .rpc("has_permission", { p_app: "degerlendirme", p_resource: "period_type_weights", p_action: action });
      if (error) throw new DatabaseError(error);
      return data === true;
    },

    /** Kaydetme ekler, günceller ve siler: üç izin birden gerekir. */
    async canEditWeights() {
      const results = await Promise.all(
        (["create", "update", "delete"] as const).map((action) => this.hasPermission(action)),
      );
      return results.every(Boolean);
    },
  };
}

export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

export function logTo(label: string) {
  // Yalnızca sunucu günlüğü (ADR-0013); tarayıcıya gitmez.
  return (error: unknown) => console.error(`[${label}]`, error);
}
