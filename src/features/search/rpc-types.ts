// Genel arama RPC'sinin yerel tipi (CU-z8r3fedk9n, plan §1.4, §2.7). Fonksiyon divizyon-veri'de lokal dalda
// (sema/deg360-genel-arama, 20261219110000_deg360_genel_arama); veri reposu birleşip `src/types/database.ts`
// yeniden üretilene kadar tip burada durur. database.ts elle değiştirilmez. Kalıp: features/notifications/rpc-types.ts.
// Not: tipler üretilince bu dosya silinir ve normal `.schema("deg360").rpc("search_global", ...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

export type SearchRpcArgs = {
  search_global: { p_query: string; p_limit?: number };
};

type RpcResponse = {
  data: unknown;
  error: { message: string; code?: string } | null;
};

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360.search_global fonksiyonunu çağırır. */
export function callSearchRpc<F extends keyof SearchRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args: SearchRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}

export function check<T = unknown>({ data, error }: RpcResponse): T {
  if (error) {
    const failure = new Error(error.message) as Error & { code?: string };
    failure.code = error.code;
    throw failure;
  }
  return data as T;
}
