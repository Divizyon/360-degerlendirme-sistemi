// Puanı dönemin puan seviyesine eşler (deg360.score_levels, US 3.1.2).
// Saf fonksiyon: seviyeler dışarıdan verilir.

export type ScoreLevel = {
  id: string;
  label: string;
  minScore: number;
  maxScore: number;
};

/**
 * Puanın düştüğü seviyenin kimliği. Sınırlar dahildir (min ≤ puan ≤ max).
 * Seviyeler çakışırsa alt sınırı en yüksek olan seçilir; böylece 3,0 hem
 * "2–3" hem "3–4" aralığındaysa üst seviye gelir. Uyan seviye yoksa null.
 */
export function findScoreLevelId(score: number | null, levels: readonly ScoreLevel[]): string | null {
  if (score === null) return null;

  let match: ScoreLevel | null = null;
  for (const level of levels) {
    if (score < level.minScore || score > level.maxScore) continue;
    if (match === null || level.minScore > match.minScore) match = level;
  }
  return match?.id ?? null;
}
