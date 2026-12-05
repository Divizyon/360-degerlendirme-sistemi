// Hesaplanan sonuçları deg360.participant_results satırlarına çevirir (US 3.1.2, T3.1.2-1).
// Saf fonksiyon: kaydetme işi (Server Action) bunu çağırıp satırları yazar.
// Satırlarda değerlendirici kimliği yoktur; yalnızca değerlendirici sayısı vardır.
import type { Database } from "@/types/database";

import type { CompetencyResult } from "./calculate-results";
import { RATER_TYPE_BY_RELATION } from "./period-scores";
import { findScoreLevelId, type ScoreLevel } from "./score-levels";

export type ParticipantResultInsert = Database["deg360"]["Tables"]["participant_results"]["Insert"];

export type ResultRowOptions = {
  periodId: string;
  levels: readonly ScoreLevel[];
  /**
   * Bu sayıdan az değerlendiricisi olan sonuç gizlenir (hidden_by_threshold).
   * Karar bekliyor: kişi sonucu için eşik ve öz değerlendirmenin eşiğe dahil olup olmadığı.
   * Bu yüzden varsayılan değer yok; çağıran taraf verir.
   */
  minRaterCount: number;
};

/** participant_results.avg_score numeric(5,2): iki ondalığa yuvarlanır. */
function toStoredScore(score: number): number {
  return Math.round((score + Number.EPSILON) * 100) / 100;
}

/**
 * Her yetkinlik × ilişki sonucu için bir satır.
 * Puanı olmayan sonuç (değerlendirme yok ya da puanlı cevap yok) da yazılır:
 * avg_score boş, rater_count 0. Böylece ekran "değerlendirme yok" durumunu gösterebilir.
 * Seviye, kaydedilen (yuvarlanmış) puana göre seçilir; ekranda görünen puanla aynı olsun.
 */
export function toParticipantResultRows(
  results: readonly CompetencyResult[],
  options: ResultRowOptions,
): ParticipantResultInsert[] {
  if (!Number.isInteger(options.minRaterCount) || options.minRaterCount < 1) {
    throw new RangeError(`Geçersiz eşik: ${options.minRaterCount}. Eşik 1 veya daha büyük bir tam sayı olmalıdır.`);
  }

  return results.map((result) => {
    const avgScore = result.score === null ? null : toStoredScore(result.score);
    return {
      period_id: options.periodId,
      participant_id: result.participantId,
      competency_id: result.competencyId,
      rater_type: RATER_TYPE_BY_RELATION[result.relation],
      avg_score: avgScore,
      rater_count: result.formCount,
      hidden_by_threshold: avgScore !== null && result.formCount < options.minRaterCount,
      level_id: findScoreLevelId(avgScore, options.levels),
    };
  });
}
