// Akran inceleme yetkisi işlerinin ortak Supabase yardımcıları (US 6.3.2, T6.3.2-02).
// Normal sunucu client'ı kullanılır; RLS ve veritabanı fonksiyonlarının kontrolleri geçerlidir.
import "server-only";

import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { AuthorizePeerReviewResult } from "./grant-peer-review";
import { PEER_REVIEW_GRANTS_RESOURCE } from "./rules";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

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
export async function authorizePeerReview(
  supabase: SupabaseServerClient,
  action: "read" | "create" | "update",
): Promise<AuthorizePeerReviewResult> {
  const auth = await requirePermission(PEER_REVIEW_GRANTS_RESOURCE, action, { supabase });
  if (!auth.ok) return auth;
  return { ok: true, userId: auth.user.id };
}
