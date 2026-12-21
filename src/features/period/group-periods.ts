// Groups period list rows by sprint for the /donemler sprint cards view (Revize 17).
// Pure functions only: no database access, no side effects.

import type { PeriodListItem, PeriodParticipation } from "./load-period-list";
import type { PeriodListStatus } from "./period-status";

export type SprintStatusCount = {
  status: PeriodListStatus;
  count: number;
};

export type SprintPeriodGroup = {
  sprintId: number;
  sprintName: string;
  /** Periods in this sprint, sorted by team name (Turkish locale). */
  periods: PeriodListItem[];
  /** Minimum startsAt timestamp across the card's periods. */
  earliestStartsAt: string;
  /** Maximum startsAt timestamp across the card's periods (used to sort cards newest first). */
  latestStartsAt: string;
  /** Maximum endsAt timestamp across the card's periods. */
  latestEndsAt: string;
  /**
   * Weighted completion percentage (sum completed / sum assigned) across non-draft
   * periods in the card. Null when participation data is missing or total assigned is 0.
   */
  completionPercent: number | null;
  /** Non-zero status counts in display order. */
  statusCounts: SprintStatusCount[];
};

export type GroupedPeriods = {
  /** Sprint cards ordered newest sprint first (by latestStartsAt). Empty groups are never included. */
  sprintGroups: SprintPeriodGroup[];
  /** Periods with sprintId === null (inventories, peer import), newest startsAt first. */
  standalonePeriods: PeriodListItem[];
  /** Non-zero status counts for standalone periods. */
  standaloneStatusCounts: SprintStatusCount[];
};

const STATUS_SUMMARY_ORDER: readonly PeriodListStatus[] = [
  "published",
  "approved",
  "active",
  "closed",
  "draft",
  "unknown",
];

/** Counts non-zero statuses in a stable display order for card header summary badges. */
export function summarizeStatusCounts(
  periods: readonly Pick<PeriodListItem, "status">[],
): SprintStatusCount[] {
  const counts = new Map<PeriodListStatus, number>();
  for (const period of periods) {
    counts.set(period.status, (counts.get(period.status) ?? 0) + 1);
  }
  return STATUS_SUMMARY_ORDER.flatMap((status) => {
    const count = counts.get(status) ?? 0;
    return count > 0 ? [{ status, count }] : [];
  });
}

function groupCompletionPercent(
  periods: readonly Pick<PeriodListItem, "id" | "status">[],
  participation: Record<string, PeriodParticipation> | undefined,
): number | null {
  if (!participation) return null;
  let completed = 0;
  let assigned = 0;
  for (const period of periods) {
    if (period.status === "draft") continue;
    const row = participation[period.id];
    if (!row || row.assigned <= 0) continue;
    completed += row.completed;
    assigned += row.assigned;
  }
  if (assigned === 0) return null;
  return Math.round((completed / assigned) * 100);
}

function byTeamNameTr(a: PeriodListItem, b: PeriodListItem): number {
  const teamDiff = a.teamName.localeCompare(b.teamName, "tr");
  if (teamDiff !== 0) return teamDiff;
  const sourceDiff = a.source.localeCompare(b.source, "tr");
  if (sourceDiff !== 0) return sourceDiff;
  return a.id.localeCompare(b.id);
}

function byNewestStartsAt(a: PeriodListItem, b: PeriodListItem): number {
  const timeDiff = Date.parse(b.startsAt) - Date.parse(a.startsAt);
  if (timeDiff !== 0) return timeDiff;
  return a.sprintName.localeCompare(b.sprintName, "tr");
}

/**
 * Separates filtered period rows into sprint cards (sprintId !== null) and
 * standalone periods (sprintId === null). Call after status/search filtering
 * so empty groups are never produced.
 */
export function groupPeriodsBySprint(
  periods: readonly PeriodListItem[],
  participation?: Record<string, PeriodParticipation>,
): GroupedPeriods {
  const bySprint = new Map<number, PeriodListItem[]>();
  const standalone: PeriodListItem[] = [];

  for (const period of periods) {
    if (period.sprintId === null) {
      standalone.push(period);
      continue;
    }
    const bucket = bySprint.get(period.sprintId);
    if (bucket) bucket.push(period);
    else bySprint.set(period.sprintId, [period]);
  }

  const sprintGroups: SprintPeriodGroup[] = Array.from(bySprint.entries()).map(
    ([sprintId, groupPeriods]) => {
      const sorted = [...groupPeriods].sort(byTeamNameTr);
      let earliestStartsAt = sorted[0]!.startsAt;
      let latestStartsAt = sorted[0]!.startsAt;
      let latestEndsAt = sorted[0]!.endsAt;

      for (const period of sorted.slice(1)) {
        if (Date.parse(period.startsAt) < Date.parse(earliestStartsAt)) {
          earliestStartsAt = period.startsAt;
        }
        if (Date.parse(period.startsAt) > Date.parse(latestStartsAt)) {
          latestStartsAt = period.startsAt;
        }
        if (Date.parse(period.endsAt) > Date.parse(latestEndsAt)) {
          latestEndsAt = period.endsAt;
        }
      }

      return {
        sprintId,
        sprintName: sorted[0]!.sprintName,
        periods: sorted,
        earliestStartsAt,
        latestStartsAt,
        latestEndsAt,
        completionPercent: groupCompletionPercent(sorted, participation),
        statusCounts: summarizeStatusCounts(sorted),
      };
    },
  );

  sprintGroups.sort((a, b) => {
    const timeDiff = Date.parse(b.latestStartsAt) - Date.parse(a.latestStartsAt);
    if (timeDiff !== 0) return timeDiff;
    return b.sprintId - a.sprintId;
  });

  const standalonePeriods = [...standalone].sort(byNewestStartsAt);

  return {
    sprintGroups,
    standalonePeriods,
    standaloneStatusCounts: summarizeStatusCounts(standalonePeriods),
  };
}
