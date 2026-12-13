// Puanı dönemin puan seviyesine eşler (deg360.score_levels, US 3.1.2, US 5.2.2).
// Saf fonksiyon: seviyeler dışarıdan verilir.
import type { RaterType } from "@/lib/rater-types";

export const TYPE_LEVEL_RATER_TYPES = ["self", "teammate", "mentor"] as const satisfies readonly RaterType[];

export type TypeLevelRaterType = (typeof TYPE_LEVEL_RATER_TYPES)[number];

export type ScoreLevel = {
  id: string;
  label: string;
  minScore: number;
  maxScore: number;
  raterType: RaterType | null;
};

function isTypeLevelRaterType(raterType: RaterType | null): raterType is TypeLevelRaterType {
  return raterType !== null && (TYPE_LEVEL_RATER_TYPES as readonly RaterType[]).includes(raterType);
}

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

/**
 * Değerlendirme türüne göre seviye kimliğini seçer (US 5.2.2):
 * - Satırın türü `self`, `teammate` veya `mentor` ise ve o türün kendi seviye listesi
 *   boş değilse yalnız o listeye bakar.
 * - Türün listesi boşsa ya da satır başka bir tür / birleşik (`null`) ise genel listeye (`raterType === null`) bakar.
 */
export function findScoreLevelIdForRelation(
  score: number | null,
  levels: readonly ScoreLevel[],
  raterType: RaterType | null,
): string | null {
  if (score === null) return null;

  if (isTypeLevelRaterType(raterType)) {
    const typed = levels.filter((level) => level.raterType === raterType);
    if (typed.length > 0) return findScoreLevelId(score, typed);
  }

  const general = levels.filter((level) => level.raterType === null);
  return findScoreLevelId(score, general);
}
