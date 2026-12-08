// Pure formatter and loader for the signed-in user's in-app reminder
// notifications (US 3.4.5 AC1).

import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

export type RawReminderNotificationRow = {
  id: string;
  periodId: string;
  periodTitle: string | null;
  remainingCount: number | null;
  createdAt: string;
  readAt: string | null;
};

export type ReminderNotificationItem = {
  id: string;
  periodId: string;
  periodTitle: string;
  remainingCount: number;
  message: string;
  createdAt: string;
  isRead: boolean;
};

export type LoadMyReminderNotificationsDeps = {
  getCurrentUser: () => Promise<
    | { status: "signed-out" }
    | { status: "no-role"; id: string }
    | { status: "ok"; user: { id: string; role: Role } }
  >;
  fetchNotifications: (userId: string) => Promise<readonly RawReminderNotificationRow[]>;
};

export function formatReminderNotificationMessage(
  periodTitle: string,
  remainingCount: number,
): string {
  return `${periodTitle} dönemi için ${remainingCount} tamamlanmamış değerlendirme göreviniz bulunuyor.`;
}

export function buildReminderNotifications(
  rows: readonly RawReminderNotificationRow[],
): ReminderNotificationItem[] {
  return rows
    .filter((row) => (row.remainingCount ?? 0) > 0)
    .map((row) => {
      const periodTitle = row.periodTitle?.trim() || "Değerlendirme";
      const remainingCount = row.remainingCount ?? 0;
      return {
        id: row.id,
        periodId: row.periodId,
        periodTitle,
        remainingCount,
        message: formatReminderNotificationMessage(periodTitle, remainingCount),
        createdAt: row.createdAt,
        isRead: row.readAt !== null,
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function loadMyReminderNotifications(
  deps: LoadMyReminderNotificationsDeps,
): Promise<ActionResult<ReminderNotificationItem[]>> {
  try {
    const current = await deps.getCurrentUser();
    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }

    const rows = await deps.fetchNotifications(current.user.id);
    return { ok: true, data: buildReminderNotifications(rows) };
  } catch (error) {
    console.error("Failed to load reminder notifications", error);
    return { ok: false, message: "Bildirimler yüklenemedi." };
  }
}
