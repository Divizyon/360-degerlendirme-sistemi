// Dönem kapsamı ekleme ve çıkarma doğrulama şemaları (CU-z8r3federh).
// Aynı şema hem formda hem Server Action'da kullanılır (ADR-0007).
import { z } from "zod";

import { PERIOD_SCOPE_MESSAGES, REMOVE_REASON_MAX_LENGTH } from "./rules";

const periodIdSchema = z.guid({ error: PERIOD_SCOPE_MESSAGES.periodInvalid });

const participantIdSchema = z
  .string({ error: PERIOD_SCOPE_MESSAGES.participantRequired })
  .min(1, { error: PERIOD_SCOPE_MESSAGES.participantRequired })
  .pipe(z.guid({ error: PERIOD_SCOPE_MESSAGES.participantInvalid }));

export const addParticipantSchema = z.object({
  periodId: periodIdSchema,
  participantId: participantIdSchema,
});

export const removeParticipantSchema = z.object({
  periodId: periodIdSchema,
  participantId: participantIdSchema,
  // Gerekçe isteğe bağlıdır; boş metin gönderilmez, veritabanı da boşlukları kırpar.
  reason: z
    .string()
    .trim()
    .max(REMOVE_REASON_MAX_LENGTH, { error: PERIOD_SCOPE_MESSAGES.reasonTooLong })
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export type AddParticipantInput = z.input<typeof addParticipantSchema>;
export type RemoveParticipantInput = z.input<typeof removeParticipantSchema>;
export type RemoveParticipantData = z.output<typeof removeParticipantSchema>;
