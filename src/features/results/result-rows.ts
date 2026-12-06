// Hesaplanan sonuçları deg360.participant_results satırlarına çevirir (US 3.1.2, T3.1.2-1).
// Saf fonksiyon: kaydetme işi (Server Action) bunu çağırıp satırları yazar.
// Satırlarda değerlendirici kimliği yoktur; yalnızca değerlendirici sayısı vardır.
import type { Database } from "@/types/database";

import type { CompetencyResult, Relation } from "./calculate-results";
import { RATER_TYPE_BY_RELATION } from "./period-scores";
import { findScoreLevelId, type ScoreLevel } from "./score-levels";

export type ParticipantResultInsert = Database["deg360"]["Tables"]["participant_results"]["Insert"];

/**
 * Anonim bir sonuç en az bu kadar farklı değerlendiriciden gelmelidir;
 * azsa gizlenir (hidden_by_threshold). PO kararı, 6 Aralık 2026.
 */
export const MIN_ANONYMOUS_RATER_COUNT = 3;

/**
 * Eşiğin uygulandığı ilişkiler. Öz değerlendirme anonim değildir, eşiğe girmez (PO kararı).
 * Karar bekliyor (PO): mentor ve program yürütücüsü eşiğe tabi mi? Tek kişi olduklarında
 * sonuçları hep gizlenir. Gizlilik açısından güvenli olan seçenek olarak şimdilik tabidir.
 */
export const ANONYMOUS_RELATIONS: ReadonlySet<Relation> = new Set(["peer", "mentor", "directorate"]);

export type ResultRowOptions = {
  periodId: string;
  levels: readonly ScoreLevel[];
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
  return results.map((result) => {
    const avgScore = result.score === null ? null : toStoredScore(result.score);
    return {
      period_id: options.periodId,
      participant_id: result.participantId,
      competency_id: result.competencyId,
      rater_type: RATER_TYPE_BY_RELATION[result.relation],
      avg_score: avgScore,
      rater_count: result.formCount,
      hidden_by_threshold:
        avgScore !== null &&
        ANONYMOUS_RELATIONS.has(result.relation) &&
        result.formCount < MIN_ANONYMOUS_RATER_COUNT,
      level_id: findScoreLevelId(avgScore, options.levels),
    };
  });
}
