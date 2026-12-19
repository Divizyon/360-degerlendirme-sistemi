// Dönem arası değişimlerin özeti (en çok gelişen, en yavaş ilerleyen, ortalama).
// Saf fonksiyon: veritabanına bağlanmaz; farklar hazır gelir (compare-my-periods.ts kuralı).

export type ChangeItem = { label: string; difference: number | null };

export type ChangeSummary = {
  /** Farkı olan öğeler, büyükten küçüğe. */
  ranked: ChangeItem[];
  best: ChangeItem | null;
  worst: ChangeItem | null;
  /** Farkların ortalaması, bir ondalığa yuvarlı; fark yoksa null. */
  average: number | null;
};

export function summarizeChanges(items: readonly ChangeItem[]): ChangeSummary {
  const ranked = items
    .filter((item) => item.difference !== null)
    .sort((a, b) => (b.difference ?? 0) - (a.difference ?? 0));
  if (ranked.length === 0) return { ranked, best: null, worst: null, average: null };
  const total = ranked.reduce((sum, item) => sum + (item.difference ?? 0), 0);
  return {
    ranked,
    best: ranked[0],
    worst: ranked[ranked.length - 1],
    average: Math.round((total / ranked.length) * 10) / 10,
  };
}
