// Sprint number inside its program period (038 EK 6). Sprints have their own
// names now ("Divizyon Günlüğü"…), so "Sprint 1" is not stored: it is the
// sprint's place by start date within the iteration, from 1. Pure, shared by the
// summary timeline, its sprint filter and the sprint page.

type OrdinalSprint = { id: number; startsOn: string | null };

/** Sprint id → number from 1, by start date (then id; no date last) within the given sprints. */
export function sprintOrdinals(sprints: readonly OrdinalSprint[]): Map<number, number> {
  const sorted = [...sprints].sort((a, b) => {
    if (a.startsOn !== b.startsOn) {
      if (a.startsOn === null) return 1;
      if (b.startsOn === null) return -1;
      return a.startsOn.localeCompare(b.startsOn);
    }
    return a.id - b.id;
  });
  return new Map(sorted.map((sprint, index) => [sprint.id, index + 1]));
}

/** The sprint's number, or null when it is not among the sprints. */
export function sprintOrdinal(sprints: readonly OrdinalSprint[], sprintId: number): number | null {
  return sprintOrdinals(sprints).get(sprintId) ?? null;
}

/** "Sprint 3". */
export function sprintOrdinalLabel(ordinal: number): string {
  return `Sprint ${ordinal}`;
}

/**
 * "Sprint 1 · Divizyon Günlüğü"; without a number only the name; a name that
 * is already "Sprint 1" (old data) is not repeated.
 */
export function sprintDisplayName(ordinal: number | null, name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  if (ordinal === null) return trimmed;
  const label = sprintOrdinalLabel(ordinal);
  if (trimmed === "" || trimmed.toLocaleLowerCase("tr") === label.toLocaleLowerCase("tr")) return label;
  return `${label} · ${trimmed}`;
}
