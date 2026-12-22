// Gelişim ekranında karşılaştırılan dönem çifti (prototip: "Başlangıç ↔ Sprint 3" / "Sprint 2 ↔ Sprint 3").
// Saf yardımcı: veritabanına bağlanmaz. Çift yalnız KPI, önce/sonra radarı ve değişim çubuklarını etkiler;
// çizgi grafik ve ısı haritası bütün dönemleri göstermeye devam eder.
// TV3 E3b: çiftin uçları seçili yetkinlikte en az bir kaynağı puanlı dönemlerdir; puansız dönemin adı
// başlıkta yazılmaz (yoksa "Başlangıç ↔ Sprint 4 · +2,0" gibi verisi olmayan iki dönem görünür).
import type { CompetencyTrendPeriodPoint } from "./competency-trend";

export type TrendPairId = "first-last" | "previous-last";

export type TrendPair = { id: TrendPairId; label: string };

const SERIES_KEYS = ["self", "peer", "mentor", "programTeam"] as const;

/** En az bir kaynağında puan olan dönemler; sıra korunur. */
export function scoredPoints<T extends CompetencyTrendPeriodPoint>(points: readonly T[]): T[] {
  return points.filter((point) => SERIES_KEYS.some((key) => point[key].score !== null));
}

/** Seçilebilir çiftler: ilk ↔ son (iki puanlı dönemden itibaren), önceki ↔ son (üç puanlı dönemden itibaren). */
export function trendPairs(points: readonly CompetencyTrendPeriodPoint[]): TrendPair[] {
  const scored = scoredPoints(points);
  if (scored.length < 2) return [];
  const last = scored[scored.length - 1];
  const pairs: TrendPair[] = [{ id: "first-last", label: `${scored[0].periodTitle} ↔ ${last.periodTitle}` }];
  if (scored.length >= 3) {
    pairs.push({ id: "previous-last", label: `${scored[scored.length - 2].periodTitle} ↔ ${last.periodTitle}` });
  }
  return pairs;
}

/**
 * Seçili çiftin dönemleri (yalnız puanlı dönemler). "first-last" bütün puanlı dönemleri döner (her kaynak
 * için ilk ve son karşılaştırılabilir dönem kullanılır); "previous-last" yalnız son iki puanlı dönemi.
 * Bilinmeyen ya da bu veri için geçersiz çift "first-last" sayılır.
 */
export function pairPoints<T extends CompetencyTrendPeriodPoint>(
  points: readonly T[],
  pairId: TrendPairId,
): T[] {
  const scored = scoredPoints(points);
  if (pairId === "previous-last" && scored.length >= 3) return scored.slice(-2);
  return scored;
}
