// Sprint page (/donemler/sprint/[sprintId], 038 EK 2): the squad cards of one
// sprint, moved off /donemler. Pure helpers only: the link, the route segment and the sprint.

import type { IterationSprint, PeriodListItem } from "./load-period-list";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import { sprintDisplayName, sprintOrdinal } from "./sprint-ordinal";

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

/**
 * The sprint the page shows, or null ("bulunamadı"). A sprint of the selected program
 * period: "Sprint 1 · Divizyon Günlüğü" (038 EK 6). A sprint outside it that still has
 * periods in the list (/donemler shows its card too, showcase 22 Ara): those periods'
 * sprint name, without an ordinal (its place in the program period is unknown).
 */
export function sprintPageSprint(
  sprintId: number,
  iterationSprints: readonly IterationSprint[],
  periods: readonly Pick<PeriodListItem, "sprintId" | "sprintName">[],
): { id: number; name: string } | null {
  const sprint = iterationSprints.find((item) => item.id === sprintId);
  if (sprint) return { id: sprint.id, name: sprintDisplayName(sprintOrdinal(iterationSprints, sprint.id), sprint.name) };
  const names = periods.filter((period) => period.sprintId === sprintId).map((period) => period.sprintName.trim());
  if (names.length === 0) return null;
  return { id: sprintId, name: names.find((name) => name !== "") ?? "" };
}
