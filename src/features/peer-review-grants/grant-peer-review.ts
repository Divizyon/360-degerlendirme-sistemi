// Akran inceleme yetkisi verme ve geri alma akışı (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Saf kurallar: Supabase bağlantısı actions.ts'dedir.
//
// Sıra (AGENTS.md): oturum ve izin kontrolü → Zod doğrulaması → veritabanı fonksiyonu.
// Kendine yetki verme burada da reddedilir (AC6, sunucu tarafı); veritabanı ayrıca reddeder.
import type { ActionResult } from "@/lib/action-result";

import { isKnownPeerReviewDbError, mapPeerReviewDbError, PEER_REVIEW_GRANT_MESSAGES } from "./rules";
import { grantPeerReviewSchema, revokePeerReviewSchema } from "./schemas";

export type AuthorizePeerReviewResult = { ok: true; userId: string } | { ok: false; message: string };

export interface GrantPeerReviewDeps {
  authorize(): Promise<AuthorizePeerReviewResult>;
  grant(userId: string): Promise<void>;
  logError?(error: unknown): void;
}

export interface RevokePeerReviewDeps {
  authorize(): Promise<AuthorizePeerReviewResult>;
  revoke(userId: string, reason: string | undefined): Promise<void>;
  logError?(error: unknown): void;
}

function firstIssueMessage(issues: readonly { message: string }[], fallback: string): string {
  return issues[0]?.message ?? fallback;
}

export async function grantPeerReview(
  input: unknown,
  deps: GrantPeerReviewDeps,
): Promise<ActionResult<{ userId: string }>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = grantPeerReviewSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssueMessage(parsed.error.issues, PEER_REVIEW_GRANT_MESSAGES.grantFailed) };
    }

    if (parsed.data.userId === auth.userId) {
      return { ok: false, message: PEER_REVIEW_GRANT_MESSAGES.selfGrant };
    }

    await deps.grant(parsed.data.userId);
    return { ok: true, data: parsed.data };
  } catch (error) {
    if (!isKnownPeerReviewDbError(error)) deps.logError?.(error);
    return { ok: false, message: mapPeerReviewDbError(error, PEER_REVIEW_GRANT_MESSAGES.grantFailed) };
  }
}

export async function revokePeerReview(
  input: unknown,
  deps: RevokePeerReviewDeps,
): Promise<ActionResult<{ userId: string }>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = revokePeerReviewSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssueMessage(parsed.error.issues, PEER_REVIEW_GRANT_MESSAGES.revokeFailed) };
    }

    // Kişi kendi yetkisini de geri alabilir (kendine verme yasağı yalnızca vermede geçerlidir).
    await deps.revoke(parsed.data.userId, parsed.data.reason);
    return { ok: true, data: { userId: parsed.data.userId } };
  } catch (error) {
    if (!isKnownPeerReviewDbError(error)) deps.logError?.(error);
    return { ok: false, message: mapPeerReviewDbError(error, PEER_REVIEW_GRANT_MESSAGES.revokeFailed) };
  }
}
