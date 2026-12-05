// US 2.1.1 AC3: puanlı maddeler yetkinliklere eşlenir ve 1–5 ölçeğinde
// hesaplanır. Saf fonksiyon; veritabanına bağlanmaz.
//
// Kural (karar bekliyor: onaylı puanlama kuralları gelmedi): bir yetkinliğin
// puanı, o yetkinliğe ait puanlı maddelerdeki geçerli cevapların ortalamasıdır.
// "Değerlendiremiyorum" ve puansız maddeler hesaplamaya girmez, sıfır sayılmaz.
import type { InventoryItem, InventoryRow } from "./schemas";

export type CompetencyScore = {
  competencyId: string;
  /** 1–5 arası ortalama; yuvarlanmaz, gösterirken yuvarlanır. */
  score: number;
  /** Ortalamaya giren cevap sayısı. */
  answerCount: number;
};

export function scoreInventory(row: InventoryRow, items: InventoryItem[]): CompetencyScore[] {
  const totals = new Map<string, { sum: number; count: number }>();

  for (const item of items) {
    if (!item.scored) continue;
    const value = row.scores[item.code];
    if (typeof value !== "number") continue;

    const total = totals.get(item.competencyId) ?? { sum: 0, count: 0 };
    total.sum += value;
    total.count += 1;
    totals.set(item.competencyId, total);
  }

  return [...totals].map(([competencyId, { sum, count }]) => ({
    competencyId,
    score: sum / count,
    answerCount: count,
  }));
}
