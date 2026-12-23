// Oturumdaki kişinin son dönemlerdeki genel puanları. Yetki, yayım ve sahiplik kontrolü
// kullanılan okuyuculardadır (my-results-data.ts, my-period-scores-data.ts).
import "server-only";

import type { ActionResult } from "@/lib/action-result";

import { RESULT_MESSAGES } from "./messages";
import { orderByPeriodEnd } from "./my-baseline-inventory";
import { getMyOverallScoresData } from "./my-period-scores-data";
import { loadPeriodEndDates } from "./my-progress-data";
import { getMyResultPeriodsData } from "./my-results-data";
import { buildScoreTrend, TREND_LIMIT, type ScoreTrendPoint } from "./my-score-trend";
import { logTo } from "./supabase-deps";

export type MyScoreTrend = {
  /** Eskiden yeniye. */
  points: ScoreTrendPoint[];
  /** Bitiş tarihine göre en son dönem; hiç yoksa null. */
  latestPeriodId: string | null;
};

export async function getMyScoreTrendData(): Promise<ActionResult<MyScoreTrend>> {
  const periods = await getMyResultPeriodsData();
  if (!periods.ok) return periods;

  // Liste yayımlanma sırasıyla gelir. Gelişim dönemlerin kendi sırasıyla okunur (B-20); yoksa geç
  // yayımlanan eski sprint "son puan" sanılır.
  let ordered;
  try {
    ordered = orderByPeriodEnd(periods.data, await loadPeriodEndDates(periods.data.map(({ id }) => id)));
  } catch (error) {
    logTo("getMyScoreTrendData")(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }

  // Bir fazlası okunur: çizgideki en eski dönemin de farkı bilinsin.
  const recent = ordered.slice(0, TREND_LIMIT + 1);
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
      latestPeriodId: ordered[0]?.id ?? null,
    },
  };
}
