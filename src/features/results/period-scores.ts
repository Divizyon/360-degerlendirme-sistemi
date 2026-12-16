// Veritabanındaki puan satırlarını sonuç hesaplamasının girdisine çevirir (US 3.1.2).
// Saf fonksiyonlar: veritabanına bağlanmaz.
//
// Satırlar deg360.get_period_scores'tan gelir. Bu fonksiyon yalnızca tamamlanmış
// görevlerin puanlı cevaplarını döndürür ve değerlendirici kimliği yerine dönem
// içi bir anahtar (rater_key) verir; kimin kime puan verdiği buradan anlaşılmaz.
// period_question_id AC3 (önce ölçüt ortalaması) için, rater_id mentor ve program
// ekibini adıyla göstermek için gelir (divizyon-veri #68, #99).
import type { Database } from "@/types/database";

import { RELATIONS, type AnswerInput, type Relation } from "./calculate-results";

export type RaterType = Database["deg360"]["Enums"]["rater_type"];

/**
 * Satır, katılımcının değerlendirildiği bir ilişkiden mi geliyor?
 * Kodda ilişki adları veritabanıyla aynıdır, çeviri gerekmez. Veritabanındaki
 * üye → mentor ve üye → program ekibi değerlendirmeleri (member_to_*) katılımcıyı
 * değil mentoru ve program ekibini değerlendirir; katılımcı sonucuna girmez.
 */
export function isParticipantRelation(raterType: string): raterType is Relation {
  return (RELATIONS as readonly string[]).includes(raterType);
}

/** get_period_scores'un bir satırı, soru kimliği eklendikten sonraki haliyle. */
export type PeriodScoreRow = {
  participant_id: string;
  rater_type: RaterType;
  rater_key: string;
  /** Envanter setinden gelen soruda boş (yetkinlik yerine bölümü var). */
  competency_id: string | null;
  period_question_id: string;
  score: number;
  /** Yalnız mentor ve program_team'de dolu; akranda boş. */
  rater_id?: string | null;
};

/** Dönem sorularının ağırlıkları: period_question_id → deg360.period_questions.weight. */
export type QuestionWeights = ReadonlyMap<string, number>;

/**
 * Puan satırlarını hesaplama girdisine çevirir.
 * - formId olarak rater_key kullanılır: aynı değerlendiricinin cevapları bir form sayılır.
 *   rater_key sonuca yazılmaz, yalnızca değerlendirici saymak için kullanılır.
 * - Fonksiyon yalnızca tamamlanmış görevleri döndürdüğü için her satır "submitted"tır.
 * - Katılımcıyı değerlendirmeyen ilişkilerin satırları atlanır.
 * - Soru ağırlığı get_period_scores'ta yok; period_questions'tan okunup verilir.
 *   Haritada olmayan soru 1 ağırlıkla sayılır (veritabanı varsayılanı).
 */
export function toAnswerInputs(
  rows: readonly PeriodScoreRow[],
  questionWeights?: QuestionWeights,
): AnswerInput[] {
  const answers: AnswerInput[] = [];
  for (const row of rows) {
    if (!isParticipantRelation(row.rater_type)) continue;
    answers.push({
      participantId: row.participant_id,
      formId: row.rater_key,
      formStatus: "submitted",
      relation: row.rater_type,
      competencyId: row.competency_id,
      questionId: row.period_question_id,
      answer: { kind: "score", value: Number(row.score) },
      ...(row.competency_id === null && { decimalScore: true }),
      ...(row.rater_id && { raterId: row.rater_id }),
      ...(questionWeights?.has(row.period_question_id) && {
        questionWeight: Number(questionWeights.get(row.period_question_id)),
      }),
    });
  }
  return answers;
}
