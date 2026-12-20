// Gelişim ekranının özet kartları için saf hesap (CU-z8r3fedk9n, prototip "Genel değişim" kartı).
// Bir kaynağın (öz, akran, mentor, program ekibi) ilk ve son karşılaştırılabilir puanını bulur. Eksik, gizli,
// eşik altı ya da ölçeği uymayan dönemler atlanır; böyle bir dönem farka girmez (AC4 ile aynı kural).
import type { CompetencyTrendPeriodPoint, TrendSeriesPoint } from "./competency-trend";

export type TrendSeriesKey = "self" | "peer" | "mentor" | "programTeam";

export type SeriesChange = {
  firstTitle: string;
  lastTitle: string;
  first: number;
  last: number;
  delta: number;
};

function isComparable(point: TrendSeriesPoint): point is TrendSeriesPoint & { score: number } {
  return point.status === "comparable" && point.score !== null && Number.isFinite(point.score);
}

/** İlk ve son karşılaştırılabilir dönem farklıysa değişimi döner; en az iki dönem yoksa null. */
export function seriesChange(
  points: readonly CompetencyTrendPeriodPoint[],
  key: TrendSeriesKey,
): SeriesChange | null {
  const valid = points.filter((point) => isComparable(point[key]));
  if (valid.length < 2) return null;
  const firstPoint = valid[0];
  const lastPoint = valid[valid.length - 1];
  const first = firstPoint[key].score as number;
  const last = lastPoint[key].score as number;
  return { firstTitle: firstPoint.periodTitle, lastTitle: lastPoint.periodTitle, first, last, delta: last - first };
}
