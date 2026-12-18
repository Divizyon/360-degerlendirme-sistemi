// Pure formatter and loader for the signed-in user's in-app reminder and
// period-start notifications (US 3.4.5 AC1, US 8.1.1 AC2).

import type { ActionResult } from "@/lib/action-result";
import { isRaterType, RATER_TYPES, type RaterType } from "@/lib/rater-types";
import { visibleAssignmentStatus } from "@/lib/status-labels";

export type NotificationKind = "reminder" | "period_started";

export const EVALUATIONS_PATH = "/degerlendirmelerim";
export const EVALUATIONS_LIST_PATH = `${EVALUATIONS_PATH}#gorevler`;

export const NOTIFICATION_RATER_TYPE_PHRASES: Record<RaterType, string> = {
  self: "kendin",
  teammate: "ekip arkadaşların",
  mentor: "ekibindeki üyeler",
  member_to_mentor: "mentorun",
  program_team: "üyeler",
  member_to_program_team: "program ekibi",
};

export type RawPendingAssignmentRow = {
  periodId: string;
  raterType: string;
  status: string;
};

export type PeriodPendingAssignmentSummary = {
  raterTypes: RaterType[];
  pendingCount: number;
};

export type RawReminderNotificationRow = {
  id: string;
  periodId: string;
  periodTitle: string | null;
  kind: NotificationKind;
  periodStatus: string | null;
  endsAt: string | null;
  /** Unique RaterType values from non-removed pending/draft assignments. */
  raterTypes: readonly RaterType[];
  pendingCount: number;
  remainingCount: number | null;
  createdAt: string;
  readAt: string | null;
};

export type ReminderNotificationItem = {
  id: string;
  periodId: string;
  periodTitle: string;
  kind: NotificationKind;
  title: string;
  emoji: string | null;
  remainingCount: number;
  message: string;
  deadlineText: string | null;
  actionLabel: string;
  href: string;
  createdAt: string;
  isRead: boolean;
};

export type LoadMyReminderNotificationsDeps = {
  authorize: () => Promise<
    | { ok: true; userId: string }
    | { ok: false; message: string }
  >;
  fetchNotifications: (userId: string) => Promise<readonly RawReminderNotificationRow[]>;
};

const NOTIFICATION_DAY_MONTH_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "numeric",
  month: "long",
});

const NOTIFICATION_TIME_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function summarizePendingAssignments(
  rows: readonly RawPendingAssignmentRow[],
): Map<string, PeriodPendingAssignmentSummary> {
  const grouped = new Map<
    string,
    { raterTypes: Set<RaterType>; pendingCount: number }
  >();

  for (const row of rows) {
    if (row.status !== "pending" && row.status !== "draft") continue;
    if (!isRaterType(row.raterType)) continue;

    let entry = grouped.get(row.periodId);
    if (!entry) {
      entry = { raterTypes: new Set<RaterType>(), pendingCount: 0 };
      grouped.set(row.periodId, entry);
    }
    entry.raterTypes.add(row.raterType);
    entry.pendingCount += 1;
  }

  const summaries = new Map<string, PeriodPendingAssignmentSummary>();
  for (const [periodId, entry] of grouped) {
    summaries.set(periodId, {
      raterTypes: RATER_TYPES.filter((type) => entry.raterTypes.has(type)),
      pendingCount: entry.pendingCount,
    });
  }
  return summaries;
}

export function formatReminderNotificationMessage(
  periodTitle: string,
  remainingCount: number,
): string {
  return `${periodTitle} dönemi için ${remainingCount} tamamlanmamış değerlendirme göreviniz bulunuyor.`;
}

export function formatNotificationRaterTypes(
  raterTypes: readonly RaterType[],
): string {
  const unique = new Set(raterTypes);
  const phrases = RATER_TYPES.filter((type) => unique.has(type)).map(
    (type) => NOTIFICATION_RATER_TYPE_PHRASES[type],
  );

  if (phrases.length === 0) return "";
  if (phrases.length === 1) return phrases[0];
  if (phrases.length === 2) return `${phrases[0]} ve ${phrases[1]}`;
  return `${phrases.slice(0, -1).join(", ")} ve ${phrases[phrases.length - 1]}`;
}

export function formatNotificationDeadline(endsAt: string | null): string | null {
  if (!endsAt) return null;
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime())) return null;

  return `Son gün: ${NOTIFICATION_DAY_MONTH_FORMATTER.format(date)}, ${NOTIFICATION_TIME_FORMATTER.format(date)}`;
}

export function formatPeriodStartedNotification(input: {
  periodTitle: string | null;
  raterTypes: readonly RaterType[];
  pendingCount: number;
  endsAt: string | null;
}): {
  title: string;
  message: string;
  deadlineText: string | null;
  actionLabel: string;
  emoji: string;
} {
  const trimmedTitle = input.periodTitle?.trim() ?? "";
  const title = trimmedTitle ? `${trimmedTitle} dönemi başladı` : "Yeni dönem başladı";
  const uniqueTypes = new Set(input.raterTypes);

  let message: string;
  if (uniqueTypes.size === 1 && uniqueTypes.has("mentor")) {
    message = `Ekibindeki ${input.pendingCount} üyeyi değerlendirmen gerekiyor.`;
  } else if (uniqueTypes.size === 1 && uniqueTypes.has("program_team")) {
    message = `${input.pendingCount} üyeyi değerlendirmen gerekiyor.`;
  } else {
    const phrases = formatNotificationRaterTypes(input.raterTypes);
    message = phrases
      ? `${input.pendingCount} değerlendirme seni bekliyor: ${phrases}.`
      : `${input.pendingCount} değerlendirme seni bekliyor.`;
  }

  return {
    title,
    message,
    deadlineText: formatNotificationDeadline(input.endsAt),
    actionLabel: "Değerlendirmelere başla",
    emoji: "🚀",
  };
}

export function buildReminderNotifications(
  rows: readonly RawReminderNotificationRow[],
  now: Date = new Date(),
): ReminderNotificationItem[] {
  const items: ReminderNotificationItem[] = [];

  for (const row of rows) {
    const periodTitle = row.periodTitle?.trim() || "Değerlendirme";
    const isRead = row.readAt !== null;

    if (row.kind === "reminder") {
      const remainingCount = row.remainingCount ?? 0;
      if (remainingCount <= 0) continue;

      items.push({
        id: row.id,
        periodId: row.periodId,
        periodTitle,
        kind: "reminder",
        title: "Hatırlatma",
        emoji: null,
        remainingCount,
        message: formatReminderNotificationMessage(periodTitle, remainingCount),
        deadlineText: null,
        actionLabel: "Değerlendirmelerime git",
        href: EVALUATIONS_LIST_PATH,
        createdAt: row.createdAt,
        isRead,
      });
      continue;
    }

    if (
      row.periodStatus !== "active" ||
      row.raterTypes.length === 0 ||
      row.pendingCount <= 0 ||
      visibleAssignmentStatus("pending", { status: "active", endsAt: row.endsAt }, now) ===
        "not_completed"
    ) {
      continue;
    }

    const formatted = formatPeriodStartedNotification({
      periodTitle: row.periodTitle,
      raterTypes: row.raterTypes,
      pendingCount: row.pendingCount,
      endsAt: row.endsAt,
    });

    items.push({
      id: row.id,
      periodId: row.periodId,
      periodTitle,
      kind: "period_started",
      title: formatted.title,
      emoji: formatted.emoji,
      remainingCount: row.pendingCount,
      message: formatted.message,
      deadlineText: formatted.deadlineText,
      actionLabel: formatted.actionLabel,
      href: EVALUATIONS_LIST_PATH,
      createdAt: row.createdAt,
      isRead,
    });
  }

  return items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function loadMyReminderNotifications(
  deps: LoadMyReminderNotificationsDeps,
): Promise<ActionResult<ReminderNotificationItem[]>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) {
      return { ok: false, message: auth.message };
    }

    const rows = await deps.fetchNotifications(auth.userId);
    return { ok: true, data: buildReminderNotifications(rows) };
  } catch (error) {
    console.error("Failed to load reminder notifications", error);
    return { ok: false, message: "Bildirimler yüklenemedi." };
  }
}
