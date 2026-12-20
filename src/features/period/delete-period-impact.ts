// What deleting a period takes with it (task 048 EK 1, local prototype): the
// strong confirmation of a period that has started. Pure.
//
// "Yanıtlı form" counts the tasks with answers the program team can see: sent
// (`completed`) and started (`draft`). The raw answers (deg360.responses) are
// closed by RLS, so they cannot be counted with the user's session.

export type DeletionImpact = {
  /** Active (not removed) tasks of the period. */
  assignmentCount: number;
  /** Tasks with answers: sent or started. */
  answeredCount: number;
};

const ANSWERED_STATUSES = new Set(["draft", "completed"]);

export function countDeletionImpact(rows: readonly { status: string }[]): DeletionImpact {
  return {
    assignmentCount: rows.length,
    answeredCount: rows.filter((row) => ANSWERED_STATUSES.has(row.status)).length,
  };
}

/** Per period id, for the sprint page cards. */
export function countDeletionImpactByPeriod(
  rows: readonly { periodId: string; status: string }[],
): Record<string, DeletionImpact> {
  const byPeriod: Record<string, { status: string }[]> = {};
  for (const row of rows) (byPeriod[row.periodId] ??= []).push(row);
  return Object.fromEntries(
    Object.entries(byPeriod).map(([periodId, periodRows]) => [periodId, countDeletionImpact(periodRows)]),
  );
}

/** A draft keeps the simple dialog; any other status needs the strong one. */
export function needsStrongDeleteConfirmation(status: string): boolean {
  return status !== "draft";
}

/** "Bu dönem başlamış. Silinirse 118 atama ve 40 yanıtlı form kalıcı olarak gider; geri alınamaz." */
export function deletionWarningText(impact: DeletionImpact): string {
  return `Bu dönem başlamış. Silinirse ${impact.assignmentCount} atama ve ${impact.answeredCount} yanıtlı form kalıcı olarak gider; geri alınamaz.`;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** The typed name must match the shown name (extra spaces are ignored, letters are not). */
export function isDeleteConfirmationMatch(typed: string, name: string): boolean {
  const expected = normalizeName(name);
  return expected.length > 0 && normalizeName(typed) === expected;
}

/** "Kalıcı olarak sil" stays disabled until the name is typed; a draft (no strong confirmation) never waits. */
export function isDeleteBlocked(strongConfirm: { name: string } | undefined, typed: string): boolean {
  return strongConfirm !== undefined && !isDeleteConfirmationMatch(typed, strongConfirm.name);
}
