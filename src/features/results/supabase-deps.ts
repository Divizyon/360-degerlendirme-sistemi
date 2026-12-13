// Sonuç işlerinin ortak Supabase parçaları. Normal sunucu client'ı (kullanıcının oturumu)
// kullanılır; RLS geçerlidir (ADR-0005).
import "server-only";

import { createClient } from "@/lib/supabase/server";

import { DatabaseError } from "./messages";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Client ilk kullanımda kurulur; kurulurken çıkan hata kural fonksiyonunda yakalanır. */
export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function sessionDeps(supabase: () => Promise<SupabaseServerClient>) {
  return {
    async getUserId() {
      const { data, error } = await (await supabase()).auth.getClaims();
      // Eksik ya da geçersiz token "giriş yapılmamış" demektir.
      if (error || !data) return null;
      return data.claims.sub || null;
    },
  };
}

/** Supabase hata döndürdüyse DatabaseError fırlatır. */
export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

export function logTo(label: string) {
  // Yalnızca sunucu günlüğü (Vercel, ADR-0013); tarayıcıya gitmez.
  return (error: unknown) => console.error(`[${label}]`, error);
}
