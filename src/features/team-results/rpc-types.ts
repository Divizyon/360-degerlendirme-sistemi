// Ekip katılım oranı RPC'sinin yerel tipleri (CU-z8r3fedk9n).
// Fonksiyon divizyon-veri'de lokal dalda (sema/deg360-eksikler-anti, 20261219120000_deg360_ekip_katilim_orani);
// veri reposu birleşip `src/types/database.ts` yeniden üretilene kadar tipler burada durur. database.ts elle değiştirilmez.
// Not: tipler üretilince bu dosya silinir ve normal `.schema("deg360").rpc("get_team_participation", ...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

/** deg360.get_team_participation(p_period_id) satırı. */
export type TeamParticipationRpcRow = {
  period_id: string;
  team_id: number;
  assigned_count: number;
  completed_count: number;
  participation_rate: number | string | null;
};

export type TeamResultsRpcArgs = {
  get_team_participation: { p_period_id?: string | null };
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360 ekip katılım fonksiyonunu çağırır. */
export function callTeamResultsRpc<F extends keyof TeamResultsRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args?: TeamResultsRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}
