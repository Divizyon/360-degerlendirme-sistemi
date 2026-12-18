// Gelişim ekranında karşılaştırılan dönem çifti (prototip: "Başlangıç ↔ Sprint 3" / "Sprint 2 ↔ Sprint 3").
// Saf yardımcı: veritabanına bağlanmaz. Çift yalnız KPI, önce/sonra radarı ve değişim çubuklarını etkiler;
// çizgi grafik ve ısı haritası bütün dönemleri göstermeye devam eder.
import type { CompetencyTrendPeriodPoint } from "./competency-trend";

export type TrendPairId = "first-last" | "previous-last";

export type TrendPair = { id: TrendPairId; label: string };

/** Seçilebilir çiftler: ilk ↔ son (iki dönemden itibaren), önceki ↔ son (üç dönemden itibaren). */
export function trendPairs(points: readonly CompetencyTrendPeriodPoint[]): TrendPair[] {
  if (points.length < 2) return [];
  const last = points[points.length - 1];
  const pairs: TrendPair[] = [{ id: "first-last", label: `${points[0].periodTitle} ↔ ${last.periodTitle}` }];
  if (points.length >= 3) {
    pairs.push({ id: "previous-last", label: `${points[points.length - 2].periodTitle} ↔ ${last.periodTitle}` });
  }
  return pairs;
}

/**
 * Seçili çiftin dönemleri. "first-last" bütün dönemleri döner (her kaynak için ilk ve son
 * karşılaştırılabilir dönem kullanılır, önceki davranış); "previous-last" yalnız son iki dönemi.
 * Bilinmeyen ya da bu veri için geçersiz çift "first-last" sayılır.
 */
export function pairPoints<T extends CompetencyTrendPeriodPoint>(
  points: readonly T[],
  pairId: TrendPairId,
): T[] {
  if (pairId === "previous-last" && points.length >= 3) return points.slice(-2);
  return [...points];
}
