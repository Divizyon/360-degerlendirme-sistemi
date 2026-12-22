// Yetki talebi doğrulama şemaları (CU-z8r3fedk9n). Aynı şema istemcide ve Server Action'da kullanılır (ADR-0007).
import { z } from "zod";

import { ACCESS_REQUEST_MESSAGES, ACCESS_REQUEST_NOTE_MAX_LENGTH } from "./rules";

const noteSchema = z
  .string()
  .trim()
  .max(ACCESS_REQUEST_NOTE_MAX_LENGTH, { error: ACCESS_REQUEST_MESSAGES.noteTooLong })
  .optional()
  .transform((value) => (value ? value : undefined));

const requestIdSchema = z.guid({ error: ACCESS_REQUEST_MESSAGES.requestInvalid });

export const requestAccessSchema = z.object({ note: noteSchema });

export const cancelAccessRequestSchema = z.object({ requestId: requestIdSchema });

export const decideAccessRequestSchema = z.object({
  requestId: requestIdSchema,
  approve: z.boolean({ error: ACCESS_REQUEST_MESSAGES.requestInvalid }),
  note: noteSchema,
});

export type RequestAccessInput = z.input<typeof requestAccessSchema>;
export type RequestAccessData = z.output<typeof requestAccessSchema>;
export type DecideAccessRequestInput = z.input<typeof decideAccessRequestSchema>;
export type DecideAccessRequestData = z.output<typeof decideAccessRequestSchema>;
