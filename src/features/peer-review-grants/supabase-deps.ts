// Akran inceleme yetkisi işlerinin ortak Supabase yardımcıları (US 6.3.2, T6.3.2-02).
// Normal sunucu client'ı kullanılır; RLS ve veritabanı fonksiyonlarının kontrolleri geçerlidir.
import "server-only";

import { requirePermission } from "@/lib/auth/guard";
import type { SupabaseServerClient } from "@/lib/supabase/server-deps";

import type { AuthorizePeerReviewResult } from "./grant-peer-review";
import { PEER_REVIEW_GRANTS_RESOURCE } from "./rules";

export { check, DatabaseError, lazyClient, logTo, type SupabaseServerClient } from "@/lib/supabase/server-deps";

/** ortak.has_permission ile izin kontrolü; reddedilen istek audit_log'a bir kez yazılır (lib/auth/guard). */
export async function authorizePeerReview(
  supabase: SupabaseServerClient,
  action: "read" | "create" | "update",
): Promise<AuthorizePeerReviewResult> {
  const auth = await requirePermission(PEER_REVIEW_GRANTS_RESOURCE, action, { supabase });
  if (!auth.ok) return auth;
  return { ok: true, userId: auth.user.id };
}
