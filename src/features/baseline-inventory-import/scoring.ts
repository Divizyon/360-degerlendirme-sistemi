// US 2.1.1 AC3: puanlı maddeler yetkinliklere eşlenir ve 1–5 ölçeğinde
// hesaplanır. Saf fonksiyon; veritabanına bağlanmaz.
//
// Kural (karar bekliyor: onaylı puanlama kuralları gelmedi): bir yetkinliğin
// puanı, o yetkinliğe ait puanlı maddelerdeki geçerli cevapların ortalamasıdır.
// Ölçek maddesinde puan dosyadaki sayı, seçenekli maddede seçeneğin puanıdır.
// "Değerlendiremiyorum", puansız seçenek ve açık uçlu maddeler hesaplamaya girmez,
// sıfır sayılmaz. Yetkinliği olmayan madde (envanter seti) yetkinlik puanı üretmez.
import { type InventoryItem, type InventoryRow, isChoiceItem } from "./schemas";

export type CompetencyScore = {
  competencyId: string;
  /** 1–5 arası ortalama; yuvarlanmaz, gösterirken yuvarlanır. */
  score: number;
  /** Ortalamaya giren cevap sayısı. */
  answerCount: number;
};

/** Maddenin puanı: ölçekte dosyadaki sayı, seçenekli maddede seçeneğin puanı; yoksa null. */
function answerScore(row: InventoryRow, item: InventoryItem): number | null {
  if (item.scored) {
    const value = row.scores[item.code];
    return typeof value === "number" ? value : null;
  }
  if (isChoiceItem(item)) {
    const label = row.choices[item.code];
    return item.choices.find((option) => option.label === label)?.score ?? null;
  }
  return null;
}

export function scoreInventory(row: InventoryRow, items: InventoryItem[]): CompetencyScore[] {
  const totals = new Map<string, { sum: number; count: number }>();

  for (const item of items) {
    if (item.competencyId === null) continue;
    const value = answerScore(row, item);
    if (value === null) continue;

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
