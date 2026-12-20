// Önceki yayımlanmış döneme göre puan farkı (saf; veritabanına bağlanmaz).
// Fark, ekranda gösterilen bir ondalıklı puanların farkıdır; iki taraftan biri yoksa null (sıfır uydurulmaz).

export type ScoreLike = { competencyId: string; score: number | null };

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

export function scoreDelta(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined) return null;
  return roundOne(roundOne(current) - roundOne(previous));
}

/** Yetkinlik kimliğine göre önceki dönem farkları. */
export function competencyDeltas(
  current: readonly ScoreLike[],
  previous: readonly ScoreLike[] | null,
): Map<string, number | null> {
  const before = new Map((previous ?? []).map((item) => [item.competencyId, item.score]));
  return new Map(current.map((item) => [item.competencyId, scoreDelta(item.score, before.get(item.competencyId))]));
}

/** Seçili dönemden bir önceki (daha eski) dönem; liste yeniden eskiye sıralı gelir. */
export function previousPeriodId(periods: readonly { id: string }[], selectedId: string): string | null {
  const index = periods.findIndex((period) => period.id === selectedId);
  return index >= 0 && index + 1 < periods.length ? periods[index + 1].id : null;
}
