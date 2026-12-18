// Bildirim ve kullanıcı tercihi RPC'lerinin yerel tipleri (CU-z8r3fedk9n, plan §1.2, §1.3).
// Fonksiyonlar divizyon-veri'de lokal dalda (sema/ortak-bildirimler, 20261218160100); veri reposu birleşip
// `src/types/database.ts` yeniden üretilene kadar tipler burada durur. database.ts elle değiştirilmez.
// Not: tipler üretilince bu dosya silinir ve `callDeg360Rpc` yerine normal `.schema("deg360").rpc(...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

/** deg360.list_my_notifications() satırı. `kind` notification_kind enum'udur; bilinmeyen tür de gelebilir. */
export type NotificationRow = {
  id: string;
  kind: string;
  period_id: string | null;
  period_title: string | null;
  remaining_count: number | null;
  payload: unknown;
  created_at: string;
  read_at: string | null;
};

/** deg360.get_my_preferences() / set_my_preferences() satırı. */
export type PreferencesRow = {
  notify_reminder: boolean;
  notify_period: boolean;
  notify_results: boolean;
  notify_access: boolean;
  theme: string;
};

export type NotificationRpcArgs = {
  list_my_notifications: { p_limit?: number; p_only_unread?: boolean };
  count_my_unread_notifications: Record<string, never>;
  mark_notification_read: { p_id: string };
  mark_all_notifications_read: Record<string, never>;
  get_my_preferences: Record<string, never>;
  set_my_preferences: {
    p_notify_reminder?: boolean;
    p_notify_period?: boolean;
    p_notify_results?: boolean;
    p_notify_access?: boolean;
  };
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan deg360 fonksiyonlarını çağırır; adlar ve argümanlar yukarıdaki tiplerle sınırlı. */
export function callDeg360Rpc<F extends keyof NotificationRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args?: NotificationRpcArgs[F],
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
