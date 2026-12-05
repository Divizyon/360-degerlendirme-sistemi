// Veritabanındaki puan satırlarını sonuç hesaplamasının girdisine çevirir (US 3.1.2).
// Saf fonksiyonlar: veritabanına bağlanmaz.
//
// Satırlar deg360.get_period_scores'tan gelir. Bu fonksiyon yalnızca tamamlanmış
// görevlerin puanlı cevaplarını döndürür ve değerlendirici kimliği yerine dönem
// içi bir anahtar (rater_key) verir; kimin kime puan verdiği buradan anlaşılmaz.
//
// Karar bekliyor (Tech Lead):
// - period_question_id: fonksiyon şu an soru kimliği döndürmüyor. AC3 (önce ölçüt
//   ortalaması) için divizyon-veri'de eklenmesi gerekiyor; o zamana kadar bu
//   dönüştürme Supabase'e bağlanmaz.
// - İlişki adları: veritabanı ile kod arasındaki eşleme aşağıdaki tablodadır.
import type { Database } from "@/types/database";

import type { AnswerInput, Relation } from "./calculate-results";

export type RaterType = Database["deg360"]["Enums"]["rater_type"];

/**
 * Veritabanındaki değerlendirici türü → koddaki ilişki.
 * Karar bekliyor: program_team'in directorate'e karşılık gelip gelmediği.
 */
export const RELATION_BY_RATER_TYPE: Readonly<Record<RaterType, Relation>> = {
  self: "self",
  teammate: "peer",
  mentor: "mentor",
  program_team: "directorate",
};

/** Ters eşleme: sonucu veritabanına yazarken kullanılır. */
export const RATER_TYPE_BY_RELATION: Readonly<Record<Relation, RaterType>> = Object.fromEntries(
  Object.entries(RELATION_BY_RATER_TYPE).map(([raterType, relation]) => [relation, raterType]),
) as Record<Relation, RaterType>;

/** get_period_scores'un bir satırı, soru kimliği eklendikten sonraki haliyle. */
export type PeriodScoreRow = {
  participant_id: string;
  rater_type: RaterType;
  rater_key: string;
  competency_id: string;
  period_question_id: string;
  score: number;
};

/**
 * Puan satırlarını hesaplama girdisine çevirir.
 * - formId olarak rater_key kullanılır: aynı değerlendiricinin cevapları bir form sayılır.
 *   rater_key sonuca yazılmaz, yalnızca değerlendirici saymak için kullanılır.
 * - Fonksiyon yalnızca tamamlanmış görevleri döndürdüğü için her satır "submitted"tır.
 */
export function toAnswerInputs(rows: readonly PeriodScoreRow[]): AnswerInput[] {
  return rows.map((row) => ({
    participantId: row.participant_id,
    formId: row.rater_key,
    formStatus: "submitted",
    relation: RELATION_BY_RATER_TYPE[row.rater_type],
    competencyId: row.competency_id,
    questionId: row.period_question_id,
    answer: { kind: "score", value: Number(row.score) },
  }));
}
