// Where the sprint pages live (050). `?donem=<iterationId>` picks the program
// period, as on /donemler.
export const SPRINT_LIST_PATH = "/sprintler";
export const NEW_SPRINT_PATH = "/sprintler/yeni";
export const SPRINT_ITERATION_PARAM = "donem";

export function sprintListHref(iterationId: number | null): string {
  return iterationId === null ? SPRINT_LIST_PATH : `${SPRINT_LIST_PATH}?${SPRINT_ITERATION_PARAM}=${iterationId}`;
}

export function newSprintHref(iterationId: number | null): string {
  return iterationId === null ? NEW_SPRINT_PATH : `${NEW_SPRINT_PATH}?${SPRINT_ITERATION_PARAM}=${iterationId}`;
}

/** Reads `?donem=` as a positive id; anything else means "no choice". */
export function parseIterationParam(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** "/sprintler/12/duzenle" (050 EK 1). */
export function editSprintHref(sprintId: number): string {
  return `${SPRINT_LIST_PATH}/${sprintId}/duzenle`;
}

/** "/sprintler/12/katilimcilar" (050 EK 1). */
export function sprintParticipantsHref(sprintId: number): string {
  return `${SPRINT_LIST_PATH}/${sprintId}/katilimcilar`;
}

/** Reads the `[sprintId]` route segment: a positive whole number, else null. */
export function parseSprintIdSegment(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
