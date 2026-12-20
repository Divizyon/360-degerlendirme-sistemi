// Summary numbers and the timeline on the period list page (prototype "Dönemler").
// Pure functions over the loaded list: no database, `now` comes from the caller.
// Days are Turkey calendar days (fixed UTC+3, see date-time.ts).

import { PERIOD_DISPLAY_STATUSES } from "@/lib/status-labels";

import { toIstanbulDateTimeLocal } from "./date-time";
import type { PeriodListItem } from "./load-period-list";
import { UNKNOWN_PERIOD_STATUS, type PeriodListStatus } from "./period-status";

const DAY_MS = 24 * 60 * 60 * 1000;

type DatedPeriod = Pick<PeriodListItem, "startsAt" | "endsAt">;

/** "YYYY-MM-DD" of a moment in Turkey time; null for an invalid date. */
export function istanbulDay(value: Date | string): string | null {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return toIstanbulDateTimeLocal(date).slice(0, 10);
}

function dayNumber(day: string): number {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / DAY_MS;
}

function dayFromNumber(value: number): string {
  return new Date(value * DAY_MS).toISOString().slice(0, 10);
}

/** How many statuses the list has, for the KPI cards and filter counts. Every status starts at 0. */
export function countPeriodsByStatus(
  periods: readonly Pick<PeriodListItem, "status">[],
): Record<PeriodListStatus, number> {
  const counts = Object.fromEntries(
    [...PERIOD_DISPLAY_STATUSES, UNKNOWN_PERIOD_STATUS].map((status) => [status, 0]),
  ) as Record<PeriodListStatus, number>;
  for (const period of periods) counts[period.status] += 1;
  return counts;
}

/** Periods (not drafts) whose end falls in the same Turkey calendar month as `now`. */
export function countPeriodsEndingThisMonth(
  periods: readonly (DatedPeriod & Pick<PeriodListItem, "status">)[],
  now: Date,
): number {
  const month = istanbulDay(now)?.slice(0, 7);
  if (!month) return 0;
  return periods.filter(
    (period) => period.status !== "draft" && istanbulDay(period.endsAt)?.slice(0, 7) === month,
  ).length;
}

/** Calendar days from the start day to the end day (Turkey time); null for invalid dates. */
export function periodDurationDays(period: DatedPeriod): number | null {
  const start = istanbulDay(period.startsAt);
  const end = istanbulDay(period.endsAt);
  if (!start || !end) return null;
  return Math.max(0, dayNumber(end) - dayNumber(start));
}

export type TimelineDay = {
  /** "YYYY-MM-DD" */
  date: string;
  dayOfMonth: number;
  isToday: boolean;
};

export type TimelineRow<T> = {
  period: T;
  /** Index in `days` of the first and last visible day (inclusive). */
  startIndex: number;
  endIndex: number;
};

export type PeriodTimeline<T> = {
  days: TimelineDay[];
  todayIndex: number;
  rows: TimelineRow<T>[];
};

/**
 * A window of `length` days starting `daysBefore` days before today, and the
 * periods that overlap it, clipped to the window. Periods with invalid dates
 * are left out. Rows keep the input order.
 */
export function buildPeriodTimeline<T extends DatedPeriod>(
  periods: readonly T[],
  now: Date,
  { length = 14, daysBefore = 6 }: { length?: number; daysBefore?: number } = {},
): PeriodTimeline<T> {
  const today = istanbulDay(now);
  if (!today || length <= 0) return { days: [], todayIndex: -1, rows: [] };

  const first = dayNumber(today) - daysBefore;
  const last = first + length - 1;
  const days: TimelineDay[] = Array.from({ length }, (_, index) => {
    const date = dayFromNumber(first + index);
    return { date, dayOfMonth: Number(date.slice(8, 10)), isToday: date === today };
  });

  const rows: TimelineRow<T>[] = [];
  for (const period of periods) {
    const start = istanbulDay(period.startsAt);
    const end = istanbulDay(period.endsAt);
    if (!start || !end) continue;
    const startDay = dayNumber(start);
    const endDay = Math.max(startDay, dayNumber(end));
    if (endDay < first || startDay > last) continue;
    rows.push({
      period,
      startIndex: Math.max(startDay, first) - first,
      endIndex: Math.min(endDay, last) - first,
    });
  }

  return { days, todayIndex: daysBefore < length ? daysBefore : -1, rows };
}

const MONTH_YEAR = new Intl.DateTimeFormat("tr-TR", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});
const DAY_MONTH_UTC = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });

/** "Aralık 2026" for the month of `now` in Turkey. */
export function formatMonthYear(now: Date): string {
  return MONTH_YEAR.format(now);
}

/**
 * A day range for the timeline subtitle: "12 – 25 Aralık 2026", or
 * "28 Aralık 2026 – 10 Ocak 2027" when it spans two months.
 */
export function formatDayRange(first: string, last: string): string {
  const firstDate = new Date(`${first}T00:00:00Z`);
  const lastDate = new Date(`${last}T00:00:00Z`);
  const lastText = `${DAY_MONTH_UTC.format(lastDate)} ${last.slice(0, 4)}`;
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `${firstDate.getUTCDate()} – ${lastText}`;
  }
  return `${DAY_MONTH_UTC.format(firstDate)} ${first.slice(0, 4)} – ${lastText}`;
}
