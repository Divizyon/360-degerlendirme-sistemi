// Ekip sonuçları ekranının prototip ek alanları için saf hesaplar (CU-z8r3fedk9n, 2. tur).
// Yalnız zaten okunan tablolardan türetilir (period_results, participant_results); yeni puan kuralı yok:
// program genel puanı Program Geneli kartıyla aynı formülle (geçerli puan toplamı / sayısı) hesaplanır.

export type SprintTrendPoint = { sprintId: number; name: string; average: number | null };

/**
 * Sprint trendi: her sprint için, o sprintte ekip başına en son yayımlanan dönemlerin geçerli puan toplamı /
 * sayısı. Sprintler eskiden yeniye sıralı verilir. Geçerli puanı olmayan sprintin ortalaması null.
 */
export function buildSprintTrend(input: {
  sprintsOldestFirst: readonly { id: number; name: string }[];
  periods: readonly { id: string; sprintId: number }[];
  totals: readonly { periodId: string; totalScore: number | null; scoredCount: number }[];
}): SprintTrendPoint[] {
  const totalByPeriod = new Map(input.totals.map((row) => [row.periodId, row]));
  return input.sprintsOldestFirst.map((sprint) => {
    let total = 0;
    let count = 0;
    for (const period of input.periods) {
      if (period.sprintId !== sprint.id) continue;
      const row = totalByPeriod.get(period.id);
      if (!row || row.totalScore === null || row.scoredCount === 0) continue;
      total += row.totalScore;
      count += row.scoredCount;
    }
    return { sprintId: sprint.id, name: sprint.name, average: count === 0 ? null : total / count };
  });
}

/** Seçili sprintin bir önceki (daha eski) sprinte göre farkı; ikisinden biri yoksa null. */
export function previousSprintDelta(trend: readonly SprintTrendPoint[], sprintId: number): number | null {
  const index = trend.findIndex((point) => point.sprintId === sprintId);
  if (index <= 0) return null;
  const current = trend[index].average;
  const previous = trend[index - 1].average;
  return current === null || previous === null ? null : current - previous;
}

export type TeamCompetencyAverage = { periodId: string; competencyId: string; average: number | null };

/**
 * Ekip × yetkinlik ısı haritası: dönemdeki katılımcıların birleşik yetkinlik puanlarının (rater_type boş)
 * ortalaması. Gizli ya da boş puan ortalamaya girmez ve sıfır sayılmaz.
 */
export function buildTeamCompetencyAverages(
  rows: readonly { periodId: string; competencyId: string | null; score: number | null; hidden: boolean }[],
): TeamCompetencyAverage[] {
  const groups = new Map<string, { periodId: string; competencyId: string; values: number[] }>();
  for (const row of rows) {
    if (row.competencyId === null) continue;
    const key = `${row.periodId}|${row.competencyId}`;
    const group = groups.get(key) ?? { periodId: row.periodId, competencyId: row.competencyId, values: [] };
    if (!row.hidden && row.score !== null && Number.isFinite(row.score)) group.values.push(row.score);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    periodId: group.periodId,
    competencyId: group.competencyId,
    average: group.values.length === 0 ? null : group.values.reduce((a, b) => a + b, 0) / group.values.length,
  }));
}
