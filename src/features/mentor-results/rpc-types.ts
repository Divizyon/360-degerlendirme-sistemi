// Mentor sonuçları RPC'sinin yerel tipleri (CU-z8r3fedk9n).
// Fonksiyon divizyon-veri'de lokal dalda (sema/deg360-eksikler-anti, 20261219120200_deg360_mentor_degerlendiren_sayisi);
// veri reposu birleşip `src/types/database.ts` yeniden üretilene kadar tip burada durur. database.ts elle değiştirilmez.
// Not: tipler üretilince bu dosya silinir ve normal `.schema("deg360").rpc("get_my_mentor_evaluator_count", ...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

export type MentorResultsRpcArgs = {
  /** Mentorun seçili yayımlanmış döneminde kaç farklı üye tarafından değerlendirildiği (tekil integer). */
  get_my_mentor_evaluator_count: { p_period_id: string };
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360 mentor değerlendiren sayısı fonksiyonunu çağırır. */
export function callMentorResultsRpc<F extends keyof MentorResultsRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args: MentorResultsRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}
