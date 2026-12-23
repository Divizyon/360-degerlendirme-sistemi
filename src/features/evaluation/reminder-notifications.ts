// Pure formatter and loader for the signed-in user's in-app reminder and
// period-start notifications (US 3.4.5 AC1, US 8.1.1 AC2, US 8.2.1).

import type { ActionResult } from "@/lib/action-result";
import {
  isParticipantRaterType,
  isRaterType,
  RATER_TYPES,
  type RaterType,
} from "@/lib/rater-types";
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

const ISTANBUL_DAY_NUMBER_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const MS_PER_DAY = 86_400_000;

const NORMAL_REMINDER_TEMPLATES = [
  (count: number, types: string) =>
    `Hâlâ ${count} değerlendirme seni bekliyor: ${types}.`,
  (count: number, types: string) =>
    `Unutma, ${count} değerlendirmen kaldı: ${types}.`,
  (count: number, types: string) =>
    `Az kaldı! ${count} değerlendirme daha: ${types}.`,
  (count: number, types: string) =>
    `Bir göz atmaya ne dersin? ${count} değerlendirme seni bekliyor: ${types}.`,
] as const;

const DUE_TODAY_REMINDER_TEMPLATES = [
  (count: number, types: string) =>
    `Son saatler! ${count} değerlendirme seni bekliyor: ${types}.`,
  (count: number, types: string) =>
    `Bugün son gün, ${count} değerlendirmen kaldı: ${types}.`,
] as const;

function toIstanbulDayNumber(date: Date): number | null {
  if (Number.isNaN(date.getTime())) return null;
  const parts = ISTANBUL_DAY_NUMBER_FORMATTER.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

function pickTemplateByDay<T>(templates: readonly T[], dayNumber: number | null): T {
  const index =
    dayNumber === null
      ? 0
      : ((dayNumber % templates.length) + templates.length) % templates.length;
  return templates[index];
}

export function summarizePendingAssignments(
  rows: readonly RawPendingAssignmentRow[],
  allowedTypes?: readonly RaterType[],
): Map<string, PeriodPendingAssignmentSummary> {
  const allowedSet = allowedTypes ? new Set(allowedTypes) : null;
  const grouped = new Map<
    string,
    { raterTypes: Set<RaterType>; pendingCount: number }
  >();

  for (const row of rows) {
    if (row.status !== "pending" && row.status !== "draft") continue;
    if (!isRaterType(row.raterType)) continue;
    if (allowedSet && !allowedSet.has(row.raterType)) continue;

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

/** Resolves a notification period title from explicit title or `Sprint – Ekip`. */
export function formatNotificationPeriodTitle(
  title: string | null | undefined,
  sprintName: string | null | undefined,
  teamName: string | null | undefined,
): string {
  const explicit = title?.trim();
  if (explicit) return explicit;

  const parts = [sprintName?.trim(), teamName?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  if (parts.length > 0) return parts.join(" – ");
  return "Değerlendirme dönemi";
}

/**
 * The last minute people can still fill in the form. An end at exactly 00:00 (Turkey) is the end of the
 * day before, so "1 Ocak 00:00" is written as "31 Aralık, 23:59". Other times stay as they are.
 */
function lastFillableMoment(endsAt: string): Date {
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime()) || NOTIFICATION_TIME_FORMATTER.format(date) !== "00:00") return date;
  return new Date(date.getTime() - 60_000);
}

export function formatReminderNotification(input: {
  periodTitle: string | null;
  raterTypes: readonly RaterType[];
  pendingCount: number;
  endsAt: string | null;
  now?: Date;
}): {
  title: string;
  message: string;
  deadlineText: string | null;
  actionLabel: string;
  emoji: string;
} {
  const now = input.now ?? new Date();
  const nowDay = toIstanbulDayNumber(now);
  const endDate = input.endsAt ? lastFillableMoment(input.endsAt) : null;
  const endDay = endDate ? toIstanbulDayNumber(endDate) : null;
  const isDueToday = nowDay !== null && endDay !== null && nowDay === endDay;

  const trimmedTitle = input.periodTitle?.trim() ?? "";
  const phrases = formatNotificationRaterTypes(input.raterTypes);

  if (isDueToday) {
    const template = pickTemplateByDay(DUE_TODAY_REMINDER_TEMPLATES, nowDay);
    return {
      title: trimmedTitle ? `${trimmedTitle} için bugün son gün` : "Bugün son gün",
      message: template(input.pendingCount, phrases),
      deadlineText:
        endDate && !Number.isNaN(endDate.getTime())
          ? `Son saat: ${NOTIFICATION_TIME_FORMATTER.format(endDate)}`
          : null,
      actionLabel: "Değerlendirmelere devam et",
      emoji: "⏰",
    };
  }

  const template = pickTemplateByDay(NORMAL_REMINDER_TEMPLATES, nowDay);
  return {
    title: trimmedTitle ? `${trimmedTitle} için hatırlatma` : "Hatırlatma",
    message: template(input.pendingCount, phrases),
    deadlineText: formatNotificationDeadline(input.endsAt),
    actionLabel: "Değerlendirmelere devam et",
    emoji: "⏳",
  };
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
  const date = lastFillableMoment(endsAt);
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
      const participantTypes = row.raterTypes.filter(isParticipantRaterType);
      if (
        row.periodStatus !== "active" ||
        participantTypes.length === 0 ||
        row.pendingCount <= 0 ||
        visibleAssignmentStatus("pending", { status: "active", endsAt: row.endsAt }, now) ===
          "not_completed"
      ) {
        continue;
      }

      const formatted = formatReminderNotification({
        periodTitle: row.periodTitle,
        raterTypes: participantTypes,
        pendingCount: row.pendingCount,
        endsAt: row.endsAt,
        now,
      });

      items.push({
        id: row.id,
        periodId: row.periodId,
        periodTitle,
        kind: "reminder",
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
