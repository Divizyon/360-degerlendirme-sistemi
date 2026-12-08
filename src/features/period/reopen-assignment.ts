// US 1.5.1 (T1.5.1-03, AC5) – the program team reopens a sent form.
// Pure business logic: no database or Next.js imports. Everything that needs
// Supabase comes in through `deps`; the real deps are built in
// evaluation-actions.ts. The audit record is written by
// deg360.reopen_assignment in the same transaction, not by the app.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { countCharacters } from "@/lib/answer-rules";
import type { Database } from "@/types/database";

import type { PeriodAuthorization } from "./period-access";

export const REOPEN_REASON_MAX_LENGTH = 500;

export const REOPEN_MESSAGES = {
  reasonRequired: "Geri açma gerekçesi yazmalısın.",
  reasonTooLong: `Gerekçe en fazla ${REOPEN_REASON_MAX_LENGTH} karakter olabilir.`,
  notFound: "Görev bulunamadı.",
  ownForm: "Kendi formunu geri açamazsın.",
  notCompleted: "Yalnızca gönderilmiş form geri açılabilir.",
  periodNotActive: "Form yalnızca dönem açıkken geri açılabilir.",
  periodEnded: "Dönemin bitiş zamanı geçtiği için form geri açılamaz.",
  failed: "Form geri açılamadı. Lütfen tekrar dene.",
} as const;

type Tables = Database["deg360"]["Tables"];

export type ReopenAssignmentRow = Pick<
  Tables["assignments"]["Row"],
  "id" | "period_id" | "rater_id" | "status" | "removed_at"
>;
export type ReopenPeriodRow = Pick<Tables["periods"]["Row"], "status" | "ends_at">;

export type ReopenAssignmentDeps = {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize: () => Promise<PeriodAuthorization>;
  fetchAssignment: (assignmentId: string) => Promise<ReopenAssignmentRow | null>;
  fetchPeriod: (periodId: string) => Promise<ReopenPeriodRow | null>;
  /** deg360.reopen_assignment: reopens the form and writes the audit record. */
  reopenAssignment: (assignmentId: string, reason: string) => Promise<void>;
  now: () => Date;
  /** Writes technical details to the server log. Never shown to the user. */
  logError: (error: unknown) => void;
};

/** Reason for reopening: trimmed, 1–500 characters (emoji counts as one). */
export const reopenReasonSchema = z
  .string(REOPEN_MESSAGES.reasonRequired)
  .trim()
  .min(1, REOPEN_MESSAGES.reasonRequired)
  .refine((value) => countCharacters(value) <= REOPEN_REASON_MAX_LENGTH, {
    message: REOPEN_MESSAGES.reasonTooLong,
  });

const inputSchema = z.object({
  assignmentId: z.uuid(),
  // Checked below with reopenReasonSchema, so a missing reason gets its own message.
  reason: z.unknown().optional(),
});

/** Reopens a sent form while its period is active. Expected problems come back as `ok: false`. */
export async function reopenAssignment(
  input: unknown,
  deps: ReopenAssignmentDeps,
): Promise<ActionResult<{ periodId: string }>> {
  try {
    // 1. Session and role first (ADR-0005).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Input.
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: REOPEN_MESSAGES.notFound };
    const { assignmentId } = parsed.data;

    const reason = reopenReasonSchema.safeParse(parsed.data.reason);
    if (!reason.success) {
      const messages = reason.error.issues.map((issue) => issue.message);
      return { ok: false, message: messages[0], fieldErrors: { reason: messages } };
    }

    // 3. The assignment must exist, not be removed and be sent.
    const assignment = await deps.fetchAssignment(assignmentId);
    if (!assignment || assignment.removed_at !== null) {
      return { ok: false, message: REOPEN_MESSAGES.notFound };
    }
    // Nobody reopens their own form (Tech Lead, 2026-12-07); the database
    // refuses it too, this gives a clear message instead of a general error.
    if (assignment.rater_id === auth.userId) {
      return { ok: false, message: REOPEN_MESSAGES.ownForm };
    }
    if (assignment.status !== "completed") {
      return { ok: false, message: REOPEN_MESSAGES.notCompleted };
    }

    // 4. Only while the period is active and its end time has not passed.
    // After ends_at the form is read only for the rater anyway
    // (deriveReadOnlyReason), so reopening would not help.
    const period = await deps.fetchPeriod(assignment.period_id);
    if (!period) return { ok: false, message: REOPEN_MESSAGES.notFound };
    if (period.status !== "active") {
      return { ok: false, message: REOPEN_MESSAGES.periodNotActive };
    }
    const endsAt = Date.parse(period.ends_at);
    if (Number.isNaN(endsAt) || deps.now().getTime() > endsAt) {
      return { ok: false, message: REOPEN_MESSAGES.periodEnded };
    }

    // 5. The database function checks again and writes the audit record.
    await deps.reopenAssignment(assignmentId, reason.data);
    return { ok: true, data: { periodId: assignment.period_id } };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: REOPEN_MESSAGES.failed };
  }
}
