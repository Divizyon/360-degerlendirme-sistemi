// "Program geneli" card on Genel bakış (Efe, 21 Ara): how many questions the
// evaluations of the selected program period ask. Pure: no database imports.

/** "13 soru" when every evaluation has the same set size, "13–15 soru" otherwise; null without periods. */
export function questionSetLabel(countsByPeriod: readonly number[]): string | null {
  if (countsByPeriod.length === 0) return null;
  const min = Math.min(...countsByPeriod);
  const max = Math.max(...countsByPeriod);
  return min === max ? `${min} soru` : `${min}–${max} soru`;
}

/** Question count per period id (rows of period_questions), zero for periods without questions. */
export function countQuestionsByPeriod(
  periodIds: readonly string[],
  rows: readonly { period_id: string }[],
): number[] {
  const counts = new Map(periodIds.map((id) => [id, 0]));
  for (const row of rows) {
    const current = counts.get(row.period_id);
    if (current !== undefined) counts.set(row.period_id, current + 1);
  }
  return [...counts.values()];
}
