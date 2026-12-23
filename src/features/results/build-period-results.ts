// Bir dönemin bütün sonuçları (US 3.1.2, T3.1.2-1 ve T3.1.2-3). Saf fonksiyon: veritabanına
// bağlanmaz; girdiyi compute-results.ts okur, çıktıyı o yazar.
//
// Çıktı iki tabloya gider:
// - deg360.participant_results: yetkinlik × ilişki puanı (mentor ve program yürütücüsünde
//   ayrıca her değerlendiriciye bir satır) ve her yetkinliğe bir birleşik satır (rater_type ve
//   rater_id boş): öz/akran/mentor puanlarının genel puandaki tür ağırlıklarıyla ortalaması.
// - deg360.participant_type_scores: değerlendirme türü puanları ve ağırlıklı genel puan
//   (evaluation_type boş). Genel puanı oluşmayan katılımcıya genel puan satırı yazılmaz.
// - deg360.period_results: sprint toplamı, ortalaması ve puanı hesaplanan/hesaplanamayan
//   katılımcı sayıları (AC8). Geçerli genel puan yoksa toplam ve ortalama boş.
//   Hiç akranın tamamlamadığı katılımcının genel puanı participant_type_scores'a yazılır
//   ama sprint toplamına girmez; unscored_count'a sayılır (sprint-total.ts).
import type { Database } from "@/types/database";

import {
  calculateOverallScore,
  calculateTypeScore,
  calculateWeightedTypeScore,
  type CompetencyWeights,
  type OverallScoreResult,
  type QuestionScores,
  type TypeWeight,
} from "./calculate-overall-score";
import { type AnswerInput, calculateCompetencyResults, type CompetencyResult } from "./calculate-results";
import type { ExternalTypeScore } from "./external-type-scores";
import { type PeriodScoreRow, type QuestionWeights, toAnswerInputs } from "./period-scores";
import {
  type ParticipantResultInsert,
  type ResultRowOptions,
  toCombinedResultRow,
  toParticipantResultRows,
} from "./result-rows";
import type { ScoreLevel } from "./score-levels";
import { calculateSprintTotal } from "./sprint-total";

export type EvaluationType = Database["deg360"]["Enums"]["evaluation_type"];

export type ParticipantTypeScoreInsert =
  Database["deg360"]["Tables"]["participant_type_scores"]["Insert"];

export type PeriodResultInsert = Database["deg360"]["Tables"]["period_results"]["Insert"];

/**
 * Bu dönemin cevaplarından hesaplanan türler: ilişki adlarıyla aynıdır.
 * Program yürütücüsü değerlendirmesinin genel puanda türü yoktur (deg360.evaluation_type).
 * Teknik ve envanter puanları cevaplardan değil, `externalTypeScores` ile gelir (rev25b,
 * external-type-scores.ts); ağırlığı olan bir türde kişinin puanı yoksa genel puan oluşmaz.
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
  /**
   * deg360.period_competency_weights; tür puanında yetkinliklerin payı. Boşsa (eski dönemler) tür puanı
   * bütün soruların ortalamasıdır.
   */
  competencyWeights?: CompetencyWeights;
  /** Teknik ve envanter puanları (yalnız ağırlığı olan türler için okunur). */
  externalTypeScores?: readonly ExternalTypeScore[];
};

export type PeriodResults = {
  participantResults: ParticipantResultInsert[];
  typeScores: ParticipantTypeScoreInsert[];
  overall: { participantId: string; overall: OverallScoreResult; completedPeerCount: number }[];
  periodResult: PeriodResultInsert;
};

function typeScore(
  answers: readonly AnswerInput[],
  type: EvaluationType,
  competencyWeights?: CompetencyWeights,
): number | null {
  const questions = new Map<string, QuestionScores & { competencyId: string | null }>();
  for (const a of answers) {
    if (a.relation !== type || a.answer.kind !== "score") continue;
    const question = questions.get(a.questionId) ?? {
      questionId: a.questionId,
      competencyId: a.competencyId,
      scores: [],
      weight: a.questionWeight,
      decimalScore: a.decimalScore,
    };
    question.scores.push(a.answer.value);
    questions.set(a.questionId, question);
  }
  if (!competencyWeights || competencyWeights.size === 0) return calculateTypeScore([...questions.values()]);

  const byCompetency = new Map<string | null, QuestionScores[]>();
  for (const question of questions.values()) {
    byCompetency.set(question.competencyId, [...(byCompetency.get(question.competencyId) ?? []), question]);
  }
  return calculateWeightedTypeScore(byCompetency, competencyWeights);
}

/**
 * Her katılımcı × yetkinlik için birleşik satır (Tech Lead, 12 Aralık 2026). Yetkinliğin tek puanı,
 * öz/akran/mentor ilişki sonuçlarının (değerlendirici bazında değil, ilişkinin birleşik sonucu)
 * genel puandaki tür ağırlıklarıyla ortalamasıdır; eşit ortalama değildir. Genel puanla aynı
 * kural: ağırlığı olan bir türün puanı yoksa puan oluşmaz (yeniden ağırlıklandırma yok).
 * Ara adımda yuvarlama yapılmaz: yuvarlanmamış ilişki puanları kullanılır.
 */
function combinedResultRows(
  results: readonly CompetencyResult[],
  typeWeights: readonly TypeWeight[],
  options: ResultRowOptions,
): ParticipantResultInsert[] {
  const groups = new Map<string, CompetencyResult[]>();
  for (const result of results) {
    if (result.raterId !== undefined) continue;
    const key = `${result.participantId}\u0000${result.competencyId}`;
    const group = groups.get(key) ?? [];
    group.push(result);
    groups.set(key, group);
  }

  const weights = competencyWeights(typeWeights);
  const weightedTypes = new Set(weights.map((w) => w.typeId));
  return [...groups.values()].map((group) => {
    const sources = group.filter((r) => (ANSWER_EVALUATION_TYPES as readonly string[]).includes(r.relation));
    const scores = Object.fromEntries(sources.map((r) => [r.relation, r.score]));
    const combined =
      weights.length > 0 ? calculateOverallScore(scores, weights) : ({ status: "missingData", missingTypeIds: [] } as const);
    return toCombinedResultRow(
      {
        participantId: group[0].participantId,
        competencyId: group[0].competencyId,
        score: combined.status === "scored" ? combined.score : null,
        formCount: sources
          .filter((r) => weightedTypes.has(r.relation))
          .reduce((sum, r) => sum + r.formCount, 0),
      },
      options,
    );
  });
}

/**
 * Yetkinlik birleşik satırının ağırlıkları (rev25b). Teknik ve envanter puanlarının yetkinlik boyutu
 * yoktur; onlara ağırlık verilince her yetkinliğin birleşik puanı boş kalmasın diye yalnız
 * öz/akran/mentor ağırlıkları alınır ve toplamları %100'e oranlanır. Yalnız bu üç tür ağırlıklıysa
 * ağırlıklar aynen kalır (eski davranış).
 */
export function competencyWeights(typeWeights: readonly TypeWeight[]): TypeWeight[] {
  const answerWeights = typeWeights.filter((w) => (ANSWER_EVALUATION_TYPES as readonly string[]).includes(w.typeId));
  const total = answerWeights.reduce((sum, w) => sum + w.weight, 0);
  if (answerWeights.length === typeWeights.length) {
    return answerWeights.map((w) => ({ typeId: w.typeId, weight: w.weight }));
  }
  if (total <= 0) return [];
  return answerWeights.map((w) => ({ typeId: w.typeId, weight: (w.weight * 100) / total }));
}

export function buildPeriodResults(input: PeriodResultsInput): PeriodResults {
  const answers = toAnswerInputs(input.scoreRows, input.questionWeights);
  const competencyResults = calculateCompetencyResults(answers);
  const rowOptions: ResultRowOptions = { periodId: input.periodId, levels: input.levels };

  const participantResults = [
    ...toParticipantResultRows(competencyResults, rowOptions),
    ...combinedResultRows(competencyResults, input.typeWeights, rowOptions),
  ];

  const participantIds = [...new Set([...input.participantIds, ...answers.map((a) => a.participantId)])];
  // Ağırlığı olan dış türlerin puanları (teknik, envanter): katılımcı → tür → puan.
  const weightedTypes = new Set(input.typeWeights.map((w) => w.typeId));
  const external = new Map<string, ExternalTypeScore[]>();
  for (const item of input.externalTypeScores ?? []) {
    if (!weightedTypes.has(item.type)) continue;
    external.set(item.participantId, [...(external.get(item.participantId) ?? []), item]);
  }
  const typeScores: ParticipantTypeScoreInsert[] = [];
  const overall: PeriodResults["overall"] = [];

  for (const participantId of participantIds) {
    const own = answers.filter((a) => a.participantId === participantId);
    const scores: Partial<Record<EvaluationType, number | null>> = {};

    for (const type of ANSWER_EVALUATION_TYPES) {
      const score = typeScore(own, type, input.competencyWeights);
      scores[type] = score;
      if (score !== null) {
        typeScores.push({ period_id: input.periodId, participant_id: participantId, evaluation_type: type, score });
      }
    }

    for (const item of external.get(participantId) ?? []) {
      scores[item.type] = item.score;
      typeScores.push({
        period_id: input.periodId,
        participant_id: participantId,
        evaluation_type: item.type,
        score: item.score,
        source_period_id: item.sourcePeriodId,
      });
    }

    const result = calculateOverallScore(
      scores,
      input.typeWeights.map((w) => ({ typeId: w.typeId, weight: w.weight })),
    );
    // Tamamlanmış akran formu = farklı teammate rater_key (participant_results.rater_count ile aynı sayım).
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
    unscored_count: sprint.missingParticipantIds.length + sprint.noPeerParticipantIds.length,
  };

  return { participantResults, typeScores, overall, periodResult };
}
