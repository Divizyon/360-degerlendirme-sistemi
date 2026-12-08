// Manual evaluation reminder rules (US 3.4.5, T3.4.5-1).
// Pure business logic only: everything touching Supabase comes through `deps`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";

import { type AccessDeniedDeps, recordAuthDenial } from "./access-denied";

export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export const REMINDER_MESSAGES = {
  invalidInput: "Geçersiz dönem veya katılımcı bilgisi.",
  periodNotFound: "Dönem bulunamadı.",
  onlyActiveAllowed: "Hatırlatma yalnızca açık dönemlerde gönderilebilir.",
  alreadyCompleted:
    "Bu kişi tüm değerlendirmelerini tamamladığı için hatırlatma gönderilemez.",
  sendFailed: "Hatırlatma gönderilemedi. Lütfen tekrar deneyin.",
  sent: "Hatırlatma gönderildi.",
} as const;

export const sendReminderInputSchema = z.object({
  periodId: z.uuid({ error: REMINDER_MESSAGES.invalidInput }),
  userId: z.uuid({ error: REMINDER_MESSAGES.invalidInput }),
});

export type ReminderAuthorization =
  | { ok: true; userId: string }
  | { ok: false; message: string };

export type ReminderAssignmentRow = {
  id: string;
  status: DbAssignmentStatus;
  removedAt: string | null;
};

export type SendReminderResult = {
  remainingCount: number;
  sentAt: string;
};

export interface SendManualReminderDeps extends AccessDeniedDeps {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize(): Promise<ReminderAuthorization>;
  getPeriod(periodId: string): Promise<{ id: string; status: DbPeriodStatus } | null>;
  /** Lists active (`removed_at IS NULL`) assignments of `userId` in `periodId`. */
  listUserAssignments(
    periodId: string,
    userId: string,
  ): Promise<readonly ReminderAssignmentRow[]>;
  /** Inserts a `kind: "reminder"` notification row for `userId` with `remainingCount`. */
  insertReminderNotification(input: {
    userId: string;
    periodId: string;
    remainingCount: number;
  }): Promise<void>;
  /** Sets `last_reminded_at` on the participant's unsubmitted assignments. */
  markAssignmentsReminded(
    assignmentIds: readonly string[],
    remindedAtIso: string,
  ): Promise<void>;
  now(): Date;
  logError?(error: unknown): void;
}

export async function sendManualReminder(
  input: unknown,
  deps: SendManualReminderDeps,
): Promise<ActionResult<SendReminderResult>> {
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) {
      // Reddedilen istek kayda geçer (US 3.2.3 AC3); kayıt hatası reddi değiştirmez.
      const rawPeriodId =
        typeof input === "object" && input !== null && "periodId" in input
          ? (input as { periodId?: unknown }).periodId
          : undefined;
      await recordAuthDenial(deps, auth.message, "send_reminder", rawPeriodId);
      return { ok: false, message: auth.message };
    }

    // 2. Validate periodId and userId.
    const parsed = sendReminderInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: REMINDER_MESSAGES.invalidInput };
    }
    const { periodId, userId } = parsed.data;

    // 3. Verify period exists and is active.
    const period = await deps.getPeriod(periodId);
    if (!period) {
      return { ok: false, message: REMINDER_MESSAGES.periodNotFound };
    }
    if (period.status !== "active") {
      return { ok: false, message: REMINDER_MESSAGES.onlyActiveAllowed };
    }

    // 4. AC2: count remaining (unsubmitted, non-removed) assignments; block if 0.
    const assignments = await deps.listUserAssignments(periodId, userId);
    const incompleteIds = assignments
      .filter((row) => row.removedAt === null && row.status !== "completed")
      .map((row) => row.id);

    if (incompleteIds.length === 0) {
      return { ok: false, message: REMINDER_MESSAGES.alreadyCompleted };
    }

    const sentAt = deps.now().toISOString();

    // 5. AC1 & AC4: insert reminder notification and stamp last_reminded_at.
    await deps.insertReminderNotification({
      userId,
      periodId,
      remainingCount: incompleteIds.length,
    });
    await deps.markAssignmentsReminded(incompleteIds, sentAt);

    return {
      ok: true,
      data: { remainingCount: incompleteIds.length, sentAt },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: REMINDER_MESSAGES.sendFailed };
  }
}

const ISTANBUL_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Formats a reminder timestamp in Turkey time (DD.MM.YYYY HH:mm), or "—" if none. */
export function formatReminderDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return ISTANBUL_DATE_TIME_FORMATTER.format(date);
}
