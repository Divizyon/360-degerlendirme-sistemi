// Mentorun üye okuma RPC'lerinin yerel tipleri (US 7.3.1, CU-z8r3feder4). Fonksiyonlar divizyon-veri'de
// (20261217201000_deg360_mentor_uye_karsilastirma); `src/types/database.ts` yeniden üretilene kadar tipler
// burada durur (database.ts elle değiştirilmez). Kalıp: features/notifications/rpc-types.ts.
// Not: tipler üretilince bu dosya silinir ve normal `.schema("deg360").rpc(...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

export type MentorMemberRpcArgs = {
  get_mentor_members: Record<string, never>;
  get_mentor_member_scores: { p_participant_id: string; p_period_id: string };
  get_mentor_member_results: { p_participant_id: string; p_period_id: string };
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360 fonksiyonlarını çağırır; adlar ve argümanlar yukarıdaki tiplerle sınırlı. */
export function callMentorMemberRpc<F extends keyof MentorMemberRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args?: MentorMemberRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}
