// Bir dönemin bütün sonuçları (US 3.1.2, T3.1.2-1 ve T3.1.2-3). Saf fonksiyon: veritabanına
// bağlanmaz; girdiyi compute-results.ts okur, çıktıyı o yazar.
//
// Çıktı iki tabloya gider:
// - deg360.participant_results: yetkinlik × ilişki puanı (mentor ve program yürütücüsünde
//   ayrıca her değerlendiriciye bir satır).
// - deg360.participant_type_scores: değerlendirme türü puanları ve ağırlıklı genel puan
//   (evaluation_type boş). Genel puanı oluşmayan katılımcıya genel puan satırı yazılmaz.
// - deg360.period_results: sprint toplamı, ortalaması ve puanı hesaplanan/hesaplanamayan
//   katılımcı sayıları (AC8). Geçerli genel puan yoksa toplam ve ortalama boş.
//   3'ten az akranın tamamladığı katılımcının genel puanı participant_type_scores'a yazılır
//   ama sprint toplamına girmez; unscored_count'a sayılır.
import type { Database } from "@/types/database";

import {
  calculateOverallScore,
  calculateTypeScore,
  type OverallScoreResult,
  type QuestionScores,
  type TypeWeight,
} from "./calculate-overall-score";
import { type AnswerInput, calculateCompetencyResults } from "./calculate-results";
import { type PeriodScoreRow, type QuestionWeights, toAnswerInputs } from "./period-scores";
import { type ParticipantResultInsert, toParticipantResultRows } from "./result-rows";
import type { ScoreLevel } from "./score-levels";
import { calculateSprintTotal } from "./sprint-total";

export type EvaluationType = Database["deg360"]["Enums"]["evaluation_type"];

export type ParticipantTypeScoreInsert =
  Database["deg360"]["Tables"]["participant_type_scores"]["Insert"];

export type PeriodResultInsert = Database["deg360"]["Tables"]["period_results"]["Insert"];

/**
 * Bu dönemin cevaplarından hesaplanan türler: ilişki adlarıyla aynıdır.
 * Program yürütücüsü değerlendirmesinin genel puanda türü yoktur (deg360.evaluation_type).
 * Envanter ve teknik puanın kaynağı henüz belirlenmedi (PO'ya soruldu); ağırlığı varsa
 * o tür eksik sayılır ve genel puan oluşmaz.
 */
export const ANSWER_EVALUATION_TYPES = ["self", "teammate", "mentor"] as const satisfies readonly EvaluationType[];

export type PeriodResultsInput = {
  periodId: string;
  /** Dönemde değerlendirilen katılımcılar (cevabı olmayanlar da). */
  participantIds: readonly string[];
  scoreRows: readonly PeriodScoreRow[];
  questionWeights: QuestionWeights;
  levels: readonly ScoreLevel[];
  /** deg360.period_type_weights; toplamı 100 olmalı (calculateOverallScore denetler). */
  typeWeights: readonly TypeWeight[];
};

export type PeriodResults = {
  participantResults: ParticipantResultInsert[];
  typeScores: ParticipantTypeScoreInsert[];
  overall: { participantId: string; overall: OverallScoreResult; completedPeerCount: number }[];
  periodResult: PeriodResultInsert;
};

function typeScore(answers: readonly AnswerInput[], type: EvaluationType): number | null {
  const questions = new Map<string, QuestionScores & { scores: number[] }>();
  for (const a of answers) {
    if (a.relation !== type || a.answer.kind !== "score") continue;
    const question = questions.get(a.questionId) ?? {
      questionId: a.questionId,
      scores: [],
      weight: a.questionWeight,
    };
    question.scores.push(a.answer.value);
    questions.set(a.questionId, question);
  }
  return calculateTypeScore([...questions.values()]);
}

export function buildPeriodResults(input: PeriodResultsInput): PeriodResults {
  const answers = toAnswerInputs(input.scoreRows, input.questionWeights);

  const participantResults = toParticipantResultRows(calculateCompetencyResults(answers), {
    periodId: input.periodId,
    levels: input.levels,
  });

  const participantIds = [...new Set([...input.participantIds, ...answers.map((a) => a.participantId)])];
  const typeScores: ParticipantTypeScoreInsert[] = [];
  const overall: PeriodResults["overall"] = [];

  for (const participantId of participantIds) {
    const own = answers.filter((a) => a.participantId === participantId);
    const scores: Partial<Record<EvaluationType, number | null>> = {};

    for (const type of ANSWER_EVALUATION_TYPES) {
      const score = typeScore(own, type);
      scores[type] = score;
      if (score !== null) {
        typeScores.push({ period_id: input.periodId, participant_id: participantId, evaluation_type: type, score });
      }
    }

    const result = calculateOverallScore(
      scores,
      input.typeWeights.map((w) => ({ typeId: w.typeId, weight: w.weight })),
    );
    // Tamamlanmış akran formu = farklı teammate rater_key (anonimlik eşiğindeki rater_count ile aynı sayım).
    const completedPeerCount = new Set(own.filter((a) => a.relation === "teammate").map((a) => a.formId)).size;
    overall.push({ participantId, overall: result, completedPeerCount });
    if (result.status === "scored") {
      typeScores.push({
        period_id: input.periodId,
        participant_id: participantId,
        evaluation_type: null,
        score: result.score,
      });
    }
  }

  const sprint = calculateSprintTotal(overall);
  const periodResult: PeriodResultInsert = {
    period_id: input.periodId,
    total_score: sprint.total,
    average_score: sprint.average,
    scored_count: sprint.scoredCount,
    unscored_count: sprint.missingParticipantIds.length + sprint.belowPeerThresholdParticipantIds.length,
  };

  return { participantResults, typeScores, overall, periodResult };
}
