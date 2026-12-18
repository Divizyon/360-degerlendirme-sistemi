// Yetki talebi RPC'lerinin yerel tipleri (CU-z8r3fedk9n).
// Fonksiyonlar divizyon-veri'de lokal dalda (sema/deg360-yetki-talepleri, 20261218205000); veri reposu birleşip
// `src/types/database.ts` yeniden üretilene kadar tipler burada durur. database.ts elle değiştirilmez.
// Not: tipler üretilince bu dosya silinir ve `untypedDeg360Rpc` yerine normal `.schema("deg360").rpc(...)` kullanılır.
import type { SupabaseServerClient } from "@/features/peer-review-grants/supabase-deps";

export type AccessRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

/** deg360.list_access_requests() satırı. */
export type AccessRequestRow = {
  id: string;
  requester_id: string;
  requester_name: string;
  kind: string;
  note: string | null;
  status: AccessRequestStatus;
  created_at: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
};

/** deg360.list_peer_review_history() satırı. */
export type PeerReviewHistoryRow = {
  grant_id: string;
  user_id: string;
  user_name: string;
  granted_by_name: string;
  granted_at: string;
  revoked_by_name: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
};

export type AccessRequestRpcArgs = {
  request_access: { p_kind: "peer_review"; p_note?: string };
  cancel_access_request: { p_id: string };
  decide_access_request: { p_id: string; p_approve: boolean; p_note?: string };
  list_access_requests: Record<string, never>;
  list_peer_review_history: Record<string, never>;
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360 fonksiyonlarını çağırır; adlar ve argümanlar yukarıdaki tiplerle sınırlı. */
export function callDeg360Rpc<F extends keyof AccessRequestRpcArgs>(
  supabase: SupabaseServerClient,
  fn: F,
  args?: AccessRequestRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}
