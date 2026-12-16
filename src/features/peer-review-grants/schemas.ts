// Akran inceleme yetkisi verme ve geri alma doğrulama şemaları (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Aynı şema hem istemcide hem Server Action'da kullanılır (ADR-0007).
import { z } from "zod";

import { PEER_REVIEW_GRANT_MESSAGES, REVOKE_REASON_MAX_LENGTH } from "./rules";

const userIdSchema = z.guid({ error: PEER_REVIEW_GRANT_MESSAGES.userInvalid });

export const grantPeerReviewSchema = z.object({
  userId: userIdSchema,
});

export const revokePeerReviewSchema = z.object({
  userId: userIdSchema,
  // Gerekçe isteğe bağlıdır; boş metin gönderilmez, veritabanı da boşlukları kırpar.
  reason: z
    .string()
    .trim()
    .max(REVOKE_REASON_MAX_LENGTH, { error: PEER_REVIEW_GRANT_MESSAGES.reasonTooLong })
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export type GrantPeerReviewInput = z.input<typeof grantPeerReviewSchema>;
export type RevokePeerReviewInput = z.input<typeof revokePeerReviewSchema>;
export type RevokePeerReviewData = z.output<typeof revokePeerReviewSchema>;
