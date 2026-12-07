// Automatic reminder eligibility and batch runner (US 3.4.5, T3.4.5-2).
// Pure business logic with injectable `deps` so it can be unit-tested cleanly
// and invoked from a scheduled job (Supabase Edge Function / cron) once Tech
// Lead approves the system-level execution path (ADR-0002, ADR-0005).

import type { Database } from "@/types/database";

export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export type AutoReminderTrigger = "second_day" | "last_day";

export type PeriodScheduleRow = {
  id: string;
  status: DbPeriodStatus;
  startsAt: string;
  endsAt: string;
};

export type AutoReminderAssignmentRow = {
  id: string;
  raterId: string | null;
  status: DbAssignmentStatus;
  removedAt: string | null;
  lastRemindedAt: string | null;
};

export type AutoReminderTarget = {
  periodId: string;
  userId: string;
  trigger: AutoReminderTrigger;
  remainingCount: number;
  assignmentIds: string[];
};

export type AutoReminderRunSummary = {
  processedPeriods: number;
  sentCount: number;
  skippedAlreadyRemindedToday: number;
};

export interface RunAutomaticRemindersDeps {
  listActivePeriods(): Promise<readonly PeriodScheduleRow[]>;
  listPeriodAssignments(
    periodId: string,
  ): Promise<readonly AutoReminderAssignmentRow[]>;
  /** Latest reminder notification `created_at` per user for `periodId` (optional idempotency source). */
  listLastReminderTimestamps(
    periodId: string,
  ): Promise<ReadonlyMap<string, string>>;
  insertReminderNotification(row: {
    userId: string;
    periodId: string;
    remainingCount: number;
  }): Promise<void>;
  markAssignmentsReminded(
    assignmentIds: readonly string[],
    remindedAtIso: string,
  ): Promise<void>;
  now(): Date;
}

const ISTANBUL_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Formats a Date or ISO timestamp as YYYY-MM-DD in Europe/Istanbul time. */
export function toIstanbulDateKey(input: Date | string): string | null {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return null;
  return ISTANBUL_DATE_FORMATTER.format(date);
}

/** Adds whole calendar days to a YYYY-MM-DD date key without DST drift. */
function addCalendarDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Determines whether an active period should fire automatic reminders on `now`
 * (US 3.4.5 AC3):
 * - `"second_day"`: calendar day 2 of the period (`startsAt` + 1 day in Istanbul)
 * - `"last_day"`: final calendar day of the period (`endsAt` in Istanbul)
 * Returns `null` for non-active periods or any other day.
 */
export function getAutomaticReminderTrigger(
  period: PeriodScheduleRow,
  now: Date,
): AutoReminderTrigger | null {
  if (period.status !== "active") return null;

  const todayKey = toIstanbulDateKey(now);
  const startKey = toIstanbulDateKey(period.startsAt);
  const endKey = toIstanbulDateKey(period.endsAt);
  if (!todayKey || !startKey || !endKey) return null;

  const secondDayKey = addCalendarDays(startKey, 1);

  if (todayKey === endKey) return "last_day";
  if (todayKey === secondDayKey) return "second_day";
  return null;
}

/**
 * Selects participants with remaining active assignments who have not already
 * been reminded on the same Istanbul calendar day (idempotent AC1–AC4).
 */
export function selectAutomaticReminderTargets(input: {
  periodId: string;
  trigger: AutoReminderTrigger;
  assignments: readonly AutoReminderAssignmentRow[];
  lastReminderByUserId: ReadonlyMap<string, string>;
  now: Date;
}): {
  targets: AutoReminderTarget[];
  skippedAlreadyRemindedToday: number;
} {
  const todayKey = toIstanbulDateKey(input.now);
  const byUser = new Map<
    string,
    { assignmentIds: string[]; lastRemindedAt: string | null }
  >();

  for (const row of input.assignments) {
    if (row.removedAt !== null || row.raterId === null) continue;
    if (row.status === "completed") continue;

    const current = byUser.get(row.raterId) ?? {
      assignmentIds: [],
      lastRemindedAt: null,
    };
    current.assignmentIds.push(row.id);
    current.lastRemindedAt = pickLatest(
      current.lastRemindedAt,
      row.lastRemindedAt,
    );
    byUser.set(row.raterId, current);
  }

  const targets: AutoReminderTarget[] = [];
  let skippedAlreadyRemindedToday = 0;

  for (const [userId, state] of byUser) {
    const latestReminder = pickLatest(
      state.lastRemindedAt,
      input.lastReminderByUserId.get(userId) ?? null,
    );
    if (todayKey && latestReminder && toIstanbulDateKey(latestReminder) === todayKey) {
      skippedAlreadyRemindedToday += 1;
      continue;
    }

    targets.push({
      periodId: input.periodId,
      userId,
      trigger: input.trigger,
      remainingCount: state.assignmentIds.length,
      assignmentIds: state.assignmentIds,
    });
  }

  targets.sort((a, b) => a.userId.localeCompare(b.userId));
  return { targets, skippedAlreadyRemindedToday };
}

/**
 * Evaluates all active periods and dispatches automatic reminders for periods
 * on their 2nd or final day.
 */
export async function runAutomaticReminders(
  deps: RunAutomaticRemindersDeps,
): Promise<AutoReminderRunSummary> {
  const now = deps.now();
  const sentAtIso = now.toISOString();
  const periods = await deps.listActivePeriods();

  let processedPeriods = 0;
  let sentCount = 0;
  let skippedAlreadyRemindedToday = 0;

  for (const period of periods) {
    const trigger = getAutomaticReminderTrigger(period, now);
    if (!trigger) continue;

    processedPeriods += 1;
    const [assignments, lastReminderByUserId] = await Promise.all([
      deps.listPeriodAssignments(period.id),
      deps.listLastReminderTimestamps(period.id),
    ]);

    const selected = selectAutomaticReminderTargets({
      periodId: period.id,
      trigger,
      assignments,
      lastReminderByUserId,
      now,
    });
    skippedAlreadyRemindedToday += selected.skippedAlreadyRemindedToday;

    for (const target of selected.targets) {
      await deps.insertReminderNotification({
        userId: target.userId,
        periodId: target.periodId,
        remainingCount: target.remainingCount,
      });
      await deps.markAssignmentsReminded(target.assignmentIds, sentAtIso);
      sentCount += 1;
    }
  }

  return {
    processedPeriods,
    sentCount,
    skippedAlreadyRemindedToday,
  };
}

function pickLatest(first: string | null, second: string | null): string | null {
  if (!first) return second;
  if (!second) return first;
  return Date.parse(second) > Date.parse(first) ? second : first;
}
