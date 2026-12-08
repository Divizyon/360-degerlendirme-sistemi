// US 3.4.6 (T3.4.6-1) – how long a rater took to fill in a form.
// Pure functions: no database or Next.js imports. The duration is the time
// between the first opening of the form (assignments.first_opened_at) and
// sending it (assignments.completed_at), not per question (AC1). It is shown
// only in the program team's assignment list (AC3) and never used in results (AC4).

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Milliseconds from the first opening to sending. Returns null when either
 * time is missing or cannot be read, or when sending is before opening.
 */
export function calculateFormDurationMs(
  firstOpenedAt: string | null,
  completedAt: string | null,
): number | null {
  if (firstOpenedAt === null || completedAt === null) return null;

  const openedMs = Date.parse(firstOpenedAt);
  const completedMs = Date.parse(completedAt);
  if (Number.isNaN(openedMs) || Number.isNaN(completedMs)) return null;
  if (completedMs < openedMs) return null;

  return completedMs - openedMs;
}

/**
 * Short Turkish text for a duration, rounded down:
 * null → "—", under a minute → "1 dk'dan az", "12 dk", "1 sa 5 dk", "2 sa",
 * "2 gün 3 sa", "2 gün".
 */
export function formatFormDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms < MINUTE_MS) return "1 dk'dan az";

  if (ms < HOUR_MS) return `${Math.floor(ms / MINUTE_MS)} dk`;

  if (ms < DAY_MS) {
    const hours = Math.floor(ms / HOUR_MS);
    const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);
    return minutes === 0 ? `${hours} sa` : `${hours} sa ${minutes} dk`;
  }

  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  return hours === 0 ? `${days} gün` : `${days} gün ${hours} sa`;
}
