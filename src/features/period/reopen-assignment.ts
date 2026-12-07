// Reopening a sent form (US 1.5.1 AC5). Business rules only; the real `deps` are in
// `reopen-assignment-action.ts`.
//
// Only the program team may do it (permission assignments:update), and always with a
// reason: deg360.reopen_assignment writes who, when and why to audit_log. The database
// also refuses: your own form, a removed task, a task that is not sent yet, and a
// period that is not active or already ended.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

export const REOPEN_MESSAGES = {
  invalid: "Görev bilgisi geçersiz.",
  reasonRequired: "Geri açma gerekçesini yazın.",
  reasonTooLong: "Gerekçe en fazla 500 karakter olabilir.",
  forbidden: "Formu geri açma yetkiniz yok.",
  failed: "Form geri açılamadı. Lütfen tekrar deneyin.",
} as const;

export const MAX_REASON_LENGTH = 500;

export const reopenInputSchema = z.object({
  assignmentId: z.guid({ error: REOPEN_MESSAGES.invalid }),
  reason: z
    .string({ error: REOPEN_MESSAGES.reasonRequired })
    .trim()
    .min(1, { error: REOPEN_MESSAGES.reasonRequired })
    .max(MAX_REASON_LENGTH, { error: REOPEN_MESSAGES.reasonTooLong }),
});

const INSUFFICIENT_PRIVILEGE = "42501";
/** The database's own message is written for the person ("Dönem kapandı; form geri açılamaz."). */
const RULE_REFUSED = "P0001";

export interface ReopenAssignmentDeps {
  /** Session and permission check (assignments:update), the first step. */
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /** Calls deg360.reopen_assignment. Must throw an error carrying `code` and `message` on failure. */
  reopen(assignmentId: string, reason: string): Promise<void>;
  logError?(error: unknown): void;
}

export async function reopenAssignment(
  input: unknown,
  deps: ReopenAssignmentDeps,
): Promise<ActionResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const parsed = reopenInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const message = issue?.message ?? REOPEN_MESSAGES.invalid;
      return { ok: false, message, fieldErrors: { [String(issue?.path[0] ?? "assignmentId")]: [message] } };
    }

    try {
      await deps.reopen(parsed.data.assignmentId, parsed.data.reason);
    } catch (error) {
      if (hasCode(error, INSUFFICIENT_PRIVILEGE)) return { ok: false, message: REOPEN_MESSAGES.forbidden };
      if (hasCode(error, RULE_REFUSED) && error instanceof Error && error.message) {
        return { ok: false, message: error.message };
      }
      throw error;
    }
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: REOPEN_MESSAGES.failed };
  }
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
