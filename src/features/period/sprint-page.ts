// Sprint page (/donemler/sprint/[sprintId], 038 EK 2): the squad cards of one
// sprint, moved off /donemler. Pure helpers only: the link and the subtitle.

import { formatShortTurkishDateRange } from "./period-groups";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import type { OverviewRow } from "./period-overview-table";

/** "/donemler/sprint/11?donem=7": the iteration keeps the back link on the same program period. */
export function sprintPageHref(sprintId: number, iterationId: number | null): string {
  const base = `${PERIOD_LIST_PATH}/sprint/${sprintId}`;
  return iterationId === null ? base : `${base}?donem=${iterationId}`;
}

/** Reads the `[sprintId]` route segment; only a positive whole number. */
export function parseSprintId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/** "Güz 2026 Dönemi · 21–25 Ara · 4 squad • 46 kişi"; parts without data are left out. */
export function sprintPageSubtitle(
  iterationName: string | null,
  row: Pick<OverviewRow, "startsAt" | "endsAt" | "scopeText"> | null,
): string {
  return [
    iterationName?.trim(),
    row ? formatShortTurkishDateRange(row.startsAt, row.endsAt) : null,
    row?.scopeText,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}
