// "Program geneli" card on Genel bakış (Efe, 21 Ara): how many questions the
// evaluations of the selected program period ask. Pure: no database imports.

/**
 * "13 soru" when every evaluation has the same set size, "13–15 soru" otherwise;
 * null without periods. A period with no questions yet (its form is not set up)
 * is left out, so the label does not read "0–13 soru" (inceleme K-2).
 */
export function questionSetLabel(countsByPeriod: readonly number[]): string | null {
  const counts = countsByPeriod.filter((count) => count > 0);
  if (counts.length === 0) return null;
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  return min === max ? `${min} soru` : `${min}–${max} soru`;
}
