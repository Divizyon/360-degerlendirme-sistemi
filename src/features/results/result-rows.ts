// Hesaplanan sonuçları deg360.participant_results satırlarına çevirir (US 3.1.2, T3.1.2-1).
// Saf fonksiyon: kaydetme işi (Server Action) bunu çağırıp satırları yazar.
// Satırlarda değerlendirici kimliği yoktur; yalnızca değerlendirici sayısı vardır.
import type { Database } from "@/types/database";

import type { CompetencyResult, Relation } from "./calculate-results";
import { findScoreLevelIdForRelation, type ScoreLevel } from "./score-levels";

export type ParticipantResultInsert = Database["deg360"]["Tables"]["participant_results"]["Insert"];

/**
 * Anonim bir sonuç en az bu kadar farklı değerlendiriciden gelmelidir;
 * azsa gizlenir (hidden_by_threshold). PO kararı, 6 Aralık 2026.
 */
export const MIN_ANONYMOUS_RATER_COUNT = 3;

/**
 * Eşiğin uygulandığı ilişkiler: yalnızca akran (PO kararı, 6 Aralık 2026).
 * Öz değerlendirme, mentorun ve program yürütücüsünün katılımcıya yaptığı değerlendirme
 * anonim değildir; eşik aranmaz ve değerlendirici sayısından bağımsız olarak genel puana girer.
 * Bir katılımcının birden fazla mentoru olabilir; mentor puanı hepsinin ortalamasıdır.
 * Katılımcıya bireysel değerlendirici puanı gösterilmemesi ekranın işidir (program ekibi detayı görür).
 */
export const ANONYMOUS_RELATIONS: ReadonlySet<Relation> = new Set(["teammate"]);

export type ResultRowOptions = {
  periodId: string;
  levels: readonly ScoreLevel[];
};

/** participant_results.avg_score numeric(5,2): iki ondalığa yuvarlanır. */
export function toStoredScore(score: number): number {
  return Math.round((score + Number.EPSILON) * 100) / 100;
}

/** Sonuç anonimlik eşiğinin altında mı (yalnızca akranda, puanı varsa). */
export function isBelowAnonymityThreshold(
  result: Pick<CompetencyResult, "relation" | "score" | "formCount">,
): boolean {
  return (
    result.score !== null &&
    ANONYMOUS_RELATIONS.has(result.relation) &&
    result.formCount < MIN_ANONYMOUS_RATER_COUNT
  );
}

/**
 * Her yetkinlik × ilişki sonucu için bir satır; mentor ve program yürütücüsünde ayrıca
 * her değerlendiriciye bir satır (rater_id dolu). Eşik yalnızca akranda uygulandığı için
 * değerlendirici bazındaki satırlar gizlenmez.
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
      rater_type: result.relation,
      rater_id: result.raterId ?? null,
      avg_score: avgScore,
      rater_count: result.formCount,
      hidden_by_threshold: isBelowAnonymityThreshold(result),
      level_id: findScoreLevelIdForRelation(avgScore, options.levels, result.relation),
    };
  });
}

export type CombinedResultInput = {
  participantId: string;
  competencyId: string;
  /** Tür ağırlıklı yetkinlik puanı, yuvarlanmamış; eksik tür varsa null. */
  score: number | null;
  /** Puana katkı veren gönderilmiş form sayısı (birleşik ilişki satırlarının toplamı). */
  formCount: number;
  /** Yetkinliğin akran sonucu eşik altında. */
  peerHidden: boolean;
};

/**
 * Yetkinliğin birleşik satırı (Tech Lead, 12 Aralık 2026): rater_type ve rater_id boş.
 * Program İzleme (pizle_360_v1.competency_score) ve program geneli bu satırı okur.
 * - avg_score: kaydedilirken iki ondalığa yuvarlanır; puan yoksa boş ve rater_count 0.
 * - hidden_by_threshold: akran sonucu eşik altındaysa birleşik satır da gizli sayılır.
 * - level_id: genel seviye listesinden (rater_type boş score_levels).
 */
export function toCombinedResultRow(
  input: CombinedResultInput,
  options: ResultRowOptions,
): ParticipantResultInsert {
  const avgScore = input.score === null ? null : toStoredScore(input.score);
  return {
    period_id: options.periodId,
    participant_id: input.participantId,
    competency_id: input.competencyId,
    rater_type: null,
    rater_id: null,
    avg_score: avgScore,
    rater_count: avgScore === null ? 0 : input.formCount,
    hidden_by_threshold: input.peerHidden,
    level_id: findScoreLevelIdForRelation(avgScore, options.levels, null),
  };
}
