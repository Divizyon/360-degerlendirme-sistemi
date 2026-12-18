// Yorum türlü _v2 RPC'lerinin yerel tipleri (CU-z8r3fedk9n, UI 12/13).
// Fonksiyonlar divizyon-veri'de lokal dalda (sema/deg360-yorum-turu, 20261219100000); veri reposu birleşip
// `src/types/database.ts` yeniden üretilene kadar tipler burada durur. database.ts elle değiştirilmez.
// Tipler üretilince bu dosya silinir ve normal `.schema("deg360").rpc(...)` kullanılır.
import type { ServerClient } from "@/lib/auth/guard";

export type CommentRpcArgs = {
  /** Katılımcının kendi yorumları: competency_id, rater_type, comment_kind, texts[], rater_id. */
  get_my_comments_v2: { p_period_id: string };
  /** Program ekibi (responses:read): participant_id, competency_id, rater_type, comment_kind, texts[], rater_id. */
  get_period_comments_v2: { p_period_id: string };
  /** Mentor / program yürütücüsünün kendi geri bildirimi: comment_kind, text_answer. */
  get_my_feedback_comments_v2: { p_period_id: string };
};

export type CommentRpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<CommentRpcResponse>;
};

/** Üretilmiş tiplerde henüz olmayan yorum fonksiyonlarını çağırır; adlar ve argümanlar yukarıdaki tiplerle sınırlı. */
export function callCommentRpc<F extends keyof CommentRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args: CommentRpcArgs[F],
): PromiseLike<CommentRpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}
