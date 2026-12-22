// Oturumdaki kişinin son dönemlerdeki genel puanları. Yetki, yayım ve sahiplik kontrolü
// kullanılan okuyuculardadır (my-results-data.ts, my-period-scores-data.ts).
import "server-only";

import type { ActionResult } from "@/lib/action-result";

import { getMyOverallScoresData } from "./my-period-scores-data";
import { getMyResultPeriodsData } from "./my-results-data";
import { buildScoreTrend, TREND_LIMIT, type ScoreTrendPoint } from "./my-score-trend";

export type MyScoreTrend = {
  /** Eskiden yeniye. */
  points: ScoreTrendPoint[];
  /** En son yayımlanan dönem; hiç yoksa null. */
  latestPeriodId: string | null;
};

export async function getMyScoreTrendData(): Promise<ActionResult<MyScoreTrend>> {
  const periods = await getMyResultPeriodsData();
  if (!periods.ok) return periods;

  // Bir fazlası okunur: çizgideki en eski dönemin de farkı bilinsin.
  const recent = periods.data.slice(0, TREND_LIMIT + 1);
  const scores = await Promise.all(recent.map((period) => getMyOverallScoresData(period.id)));
  const failed = scores.find((score) => !score.ok);
  // Eksik puanla çizilen çizgi yanlış olur; bir okuma bile düşerse hata gösterilir.
  if (failed && !failed.ok) return failed;

  return {
    ok: true,
    data: {
      points: buildScoreTrend(
        recent,
        scores.map((score) => (score.ok ? score.data : undefined)),
      ).slice(-TREND_LIMIT),
      latestPeriodId: periods.data[0]?.id ?? null,
    },
  };
}
