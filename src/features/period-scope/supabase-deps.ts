// Dönem kapsamı işlerinin ortak Supabase yardımcıları (CU-z8r3federh).
// Normal sunucu client'ı kullanılır (kullanıcının oturumu); RLS ve veritabanı fonksiyonlarının
// kontrolleri geçerlidir. Admin client kullanılmaz (ADR-0005).
import "server-only";

import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { PERIOD_SCOPE_RESOURCE } from "./rules";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type AuthorizeScopeResult = { ok: true; userId: string } | { ok: false; message: string };

export class DatabaseError extends Error {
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

/** ortak.has_permission ile izin kontrolü; reddedilen istek audit_log'a bir kez yazılır (lib/auth/guard). */
export async function authorizeScope(
  supabase: SupabaseServerClient,
  action: "read" | "create" | "update",
  periodId?: unknown,
): Promise<AuthorizeScopeResult> {
  const auth = await requirePermission(PERIOD_SCOPE_RESOURCE, action, { supabase, audit: { periodId } });
  if (!auth.ok) return auth;
  return { ok: true, userId: auth.user.id };
}
