// Veritabanındaki puan satırlarını sonuç hesaplamasının girdisine çevirir (US 3.1.2).
// Saf fonksiyonlar: veritabanına bağlanmaz.
//
// Satırlar deg360.get_period_scores'tan gelir. Bu fonksiyon yalnızca tamamlanmış
// görevlerin puanlı cevaplarını döndürür ve değerlendirici kimliği yerine dönem
// içi bir anahtar (rater_key) verir; kimin kime puan verdiği buradan anlaşılmaz.
//
// period_question_id, AC3 (önce ölçüt ortalaması) için divizyon-veri #68 ile
// fonksiyona eklendi. Migration veritabanına uygulanıp tipler yeniden üretilene
// kadar bu dönüştürme Supabase'e bağlanmaz.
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
  competency_id: string;
  period_question_id: string;
  score: number;
};

/**
 * Puan satırlarını hesaplama girdisine çevirir.
 * - formId olarak rater_key kullanılır: aynı değerlendiricinin cevapları bir form sayılır.
 *   rater_key sonuca yazılmaz, yalnızca değerlendirici saymak için kullanılır.
 * - Fonksiyon yalnızca tamamlanmış görevleri döndürdüğü için her satır "submitted"tır.
 * - Katılımcıyı değerlendirmeyen ilişkilerin satırları atlanır.
 */
export function toAnswerInputs(rows: readonly PeriodScoreRow[]): AnswerInput[] {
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
    });
  }
  return answers;
}
