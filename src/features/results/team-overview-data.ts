// Efe (22 Ara, UI/UX revizesi "Genel bakış"): the overview's charts and cards are drawn only from
// the data the page already loads (OverallCompletionData). Nothing here reads the database.
import type { CompletionActivity, CompletionRate, TeamCompletionSummary } from "./completion";

const DAY_MS = 24 * 60 * 60 * 1000;
const TURKEY_OFFSET_MS = 3 * 60 * 60 * 1000;
const WEEKDAY = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: "UTC" });

export type CumulativePoint = { date: string; day: string; total: number; added: number };

/**
 * Completed tasks to date at the end of each of the last seven days. `activity` counts the
 * completions of each day; what was completed earlier (or without a date) is the starting
 * point, so the last value always equals the "Tamamlanan görev" total.
 */
export function cumulativeCompleted(activity: CompletionActivity | undefined, completedTotal: number): CumulativePoint[] {
  if (!activity || activity.lastSevenDays.length === 0) return [];
  const inWindow = activity.lastSevenDays.reduce((sum, day) => sum + day.count, 0);
  let total = Math.max(0, completedTotal - inWindow);
  return activity.lastSevenDays.map((day) => {
    total += day.count;
    return { date: day.date, day: weekdayLabel(day.date), total, added: day.count };
  });
}

/** "Çar", "Per" … for a "YYYY-MM-DD" day. */
export function weekdayLabel(date: string): string {
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(ms) ? date : WEEKDAY.format(new Date(ms)).replace(".", "");
}

export type ClosingDays = {
  /** Whole days from the first to the last day (both included). */
  totalDays: number;
  /** Days already behind today (0 before the start, totalDays after the end). */
  passedDays: number;
};

/**
 * Days of the shown sprint (or period) and how many are behind. "Today" is the last day of
 * `activity` (the server's Turkey day), so the client never reads its own clock.
 */
export function closingDays(
  range: { startsAt: string; endsAt: string },
  activity: CompletionActivity | undefined,
): ClosingDays | null {
  const today = activity?.lastSevenDays.at(-1)?.date;
  const start = turkeyDay(range.startsAt);
  const end = turkeyDay(range.endsAt);
  if (!today || start === null || end === null || end < start) return null;
  const todayDay = Math.floor(Date.parse(`${today}T00:00:00Z`) / DAY_MS);
  const totalDays = end - start + 1;
  return { totalDays, passedDays: Math.min(totalDays, Math.max(0, todayDay - start)) };
}

function turkeyDay(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : Math.floor((ms + TURKEY_OFFSET_MS) / DAY_MS);
}

/** Teams from the furthest behind (lowest rate; no tasks last), the order of the table and the chart. */
export function teamsFromBehind(teams: readonly TeamCompletionSummary[]): TeamCompletionSummary[] {
  return [...teams].sort((a, b) => {
    const pa = a.completion.percent ?? Number.POSITIVE_INFINITY;
    const pb = b.completion.percent ?? Number.POSITIVE_INFINITY;
    return pa - pb || b.completion.remaining - a.completion.remaining || a.teamName.localeCompare(b.teamName, "tr");
  });
}

/**
 * The team furthest behind for the highlighted card: lowest rate among real teams ("Ekipsiz"
 * mentor tasks are not a team) that still have something left. Null when every team is done.
 */
export function laggingTeam(teams: readonly TeamCompletionSummary[]): TeamCompletionSummary | null {
  return (
    teamsFromBehind(teams).find(
      (team) => team.teamId !== null && team.completion.assigned > 0 && team.completion.remaining > 0,
    ) ?? null
  );
}

/** Real teams and how many finished everything ("Tamamlayan ekip"). */
export function finishedTeamCount(teams: readonly TeamCompletionSummary[]): { finished: number; total: number } {
  const real = teams.filter((team) => team.teamId !== null);
  return { finished: real.filter((team) => (team.completion.percent ?? 0) >= 100).length, total: real.length };
}

export type TeamBar = { name: string; completed: number; remaining: number; percent: number | null };

export function teamBars(teams: readonly TeamCompletionSummary[]): TeamBar[] {
  return teams.map((team) => ({
    name: team.teamName,
    completed: team.completion.completed,
    remaining: team.completion.remaining,
    percent: team.completion.percent,
  }));
}

/** "%52" or "—". */
export function percentText(rate: Pick<CompletionRate, "percent">): string {
  return rate.percent === null ? "—" : `%${rate.percent}`;
}
