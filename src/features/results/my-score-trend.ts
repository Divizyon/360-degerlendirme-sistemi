// Katılımcının dönem dönem genel puanı: Genel bakış çizgisi ve sonuç bildirimindeki puan farkı.
// Saf hesap; veriyi my-score-trend-data.ts okur.
import type { MyResultPeriodListItem } from "./load-my-results";
import type { MyOverallScore } from "./my-period-scores";

/** Çizgide gösterilen en çok dönem. */
export const TREND_LIMIT = 5;

export type ScoreTrendPoint = {
  periodId: string;
  title: string;
  score: number;
  /** Bir önceki yayımlanan dönemin puanı; yoksa null. */
  previous: number | null;
  /** Bir önceki yayımlanan döneme göre fark; o dönemin puanı yoksa null. */
  change: number | null;
};

// Fark ekranda görünen (bir ondalıklı) puanlardan hesaplanır (my-results-summary.ts ile aynı kural).
const toTenths = (score: number) => Math.round((score + Number.EPSILON) * 10);

/**
 * `periods` bitiş tarihine göre yeniden eskiye sıralıdır, `scores` aynı sıradadır. Sonuç eskiden yeniye döner;
 * puanı gösterilemeyen dönem noktalara girmez, ondan sonraki dönemin farkı da boş kalır.
 */
export function buildScoreTrend(
  periods: readonly Pick<MyResultPeriodListItem, "id" | "title">[],
  scores: readonly (MyOverallScore | undefined)[],
): ScoreTrendPoint[] {
  const scoreAt = (index: number) => {
    const overall = scores[index];
    return overall?.status === "scored" ? overall.score : null;
  };
  return periods
    .flatMap((period, index): ScoreTrendPoint[] => {
      const score = scoreAt(index);
      if (score === null) return [];
      const previous = scoreAt(index + 1);
      return [
        {
          periodId: period.id,
          title: period.title,
          score,
          previous,
          change: previous === null ? null : (toTenths(score) - toTenths(previous)) / 10,
        },
      ];
    })
    .reverse();
}
