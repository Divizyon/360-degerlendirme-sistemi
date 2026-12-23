// Genel değerlendirme puanı (US 3.1.2, T3.1.2-3). Saf fonksiyonlar: veritabanına
// bağlanmaz, yalnızca sunucuda çağrılır. Ara adımlarda yuvarlama yapılmaz;
// gösterimde formatScore kullanılır.
//
// Girdiye yalnızca tamamlanmış değerlendirmelerin geçerli puanları gelir
// (açık uçlu ve "Değerlendiremiyorum" cevapları önceden ayıklanır).
// Değerlendirme türleri serbest kimliktir (typeId): tür listesi T1.2.3-02'de belirlenir.

import { assertValidScore } from "./calculate-results";

export type QuestionScores = {
  questionId: string;
  /** Sorunun geçerli puanları (1–5). */
  scores: number[];
  /** Soru ağırlığı, çarpan olarak: 2, ağırlığı 1 olan sorunun iki katı sayılır. Girilmezse 1. */
  weight?: number;
  /** Envanter sorusu: puan ondalıklı olabilir. */
  decimalScore?: boolean;
};

/** Bir değerlendirme türünün genel puana katkısı, yüzde olarak. */
export type TypeWeight = { typeId: string; weight: number };

export type OverallScoreResult =
  | { status: "scored"; score: number }
  | { status: "missingData"; missingTypeIds: string[] };

const DEFAULT_QUESTION_WEIGHT = 1;
const TOTAL_WEIGHT = 100;
// Ondalıklı ağırlıklar (33,3 + 33,3 + 33,4) toplanırken oluşan küçük kayma için.
const WEIGHT_TOLERANCE = 1e-9;

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function assertPositiveWeight(weight: number, label: string): void {
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`Geçersiz ağırlık (${label}): ${weight}. Ağırlık sıfırdan büyük olmalıdır.`);
  }
}

/**
 * Bir değerlendirme türünün puanı (AC1, AC2).
 * Önce her sorunun ortalaması, sonra bu ortalamaların soru ağırlıklı ortalaması alınır.
 * Puanı olmayan soru hesaba girmez; hiçbir soruda puan yoksa null döner.
 */
export function calculateTypeScore(questions: QuestionScores[]): number | null {
  const seen = new Set<string>();
  let weightedSum = 0;
  let totalWeight = 0;

  for (const { questionId, scores, weight = DEFAULT_QUESTION_WEIGHT, decimalScore } of questions) {
    if (seen.has(questionId)) {
      throw new RangeError(`Aynı soru birden fazla kez verildi: ${questionId}.`);
    }
    seen.add(questionId);
    assertPositiveWeight(weight, questionId);
    scores.forEach((score) => assertValidScore(score, decimalScore));

    if (scores.length === 0) continue;
    weightedSum += average(scores) * weight;
    totalWeight += weight;
  }

  return totalWeight === 0 ? null : weightedSum / totalWeight;
}

/** Yetkinlik ağırlıkları: competency_id → yüzde (deg360.period_competency_weights). */
export type CompetencyWeights = ReadonlyMap<string, number>;

/**
 * Bir değerlendirme türünün yetkinlik ağırlıklı puanı (PO, 23 Aralık 2026).
 * Önce her yetkinliğin puanı (calculateTypeScore ile, soruları eşit), sonra bunların yetkinlik
 * ağırlıklı ortalaması alınır. Bu türde puanı olmayan yetkinlik hesaba girmez; kalan ağırlıklar
 * kendi toplamlarına oranlanır. Ağırlık satırı olmayan yetkinlik (ör. taslağa sonradan eklenen
 * soru) dönemin ortalama ağırlığıyla sayılır: cevabı kaybolmaz, ağırlığı da öne geçmez.
 */
export function calculateWeightedTypeScore(
  questionsByCompetency: ReadonlyMap<string | null, QuestionScores[]>,
  weights: CompetencyWeights,
): number | null {
  for (const [competencyId, weight] of weights) assertPositiveWeight(weight, competencyId);
  const averageWeight = average([...weights.values()]);
  let weightedSum = 0;
  let totalWeight = 0;

  for (const [competencyId, questions] of questionsByCompetency) {
    const score = calculateTypeScore(questions);
    if (score === null) continue;
    const weight = (competencyId === null ? undefined : weights.get(competencyId)) ?? averageWeight;
    weightedSum += score * weight;
    totalWeight += weight;
  }

  return totalWeight === 0 ? null : weightedSum / totalWeight;
}

/**
 * Genel değerlendirme puanı (AC3, AC4).
 * Hesaba katılan türlerin puanları yüzde ağırlıklarıyla toplanır. Hesaba katılan
 * bir türde puan yoksa genel puan oluşturulmaz; eksik türler listelenir.
 * Ağırlık listesinde olmayan türler hesaba katılmaz.
 */
export function calculateOverallScore(
  typeScores: Readonly<Record<string, number | null | undefined>>,
  weights: TypeWeight[]
): OverallScoreResult {
  assertValidWeights(weights);

  const missingTypeIds: string[] = [];
  let score = 0;

  for (const { typeId, weight } of weights) {
    // Object.hasOwn: "constructor" gibi bir kimlik, nesnenin kendi değerleri yerine
    // JavaScript'in hazır özelliklerini okumasın.
    const typeScore = Object.hasOwn(typeScores, typeId) ? typeScores[typeId] : undefined;
    if (typeScore === null || typeScore === undefined) {
      missingTypeIds.push(typeId);
      continue;
    }
    assertValidTypeScore(typeScore, typeId);
    score += typeScore * (weight / TOTAL_WEIGHT);
  }

  if (missingTypeIds.length > 0) return { status: "missingData", missingTypeIds };
  return { status: "scored", score };
}

// T1.2.3-02 bu kuralları formda zorunlu tutar; bozuk veri gelirse yanlış puan
// üretmek yerine hata verilir.
function assertValidWeights(weights: TypeWeight[]): void {
  const typeIds = new Set<string>();
  let total = 0;

  for (const { typeId, weight } of weights) {
    if (typeIds.has(typeId)) {
      throw new RangeError(`Aynı değerlendirme türüne birden fazla ağırlık verildi: ${typeId}.`);
    }
    typeIds.add(typeId);
    assertPositiveWeight(weight, typeId);
    total += weight;
  }

  if (Math.abs(total - TOTAL_WEIGHT) > WEIGHT_TOLERANCE) {
    throw new RangeError(`Ağırlıkların toplamı %${TOTAL_WEIGHT} olmalıdır (şu an: %${total}).`);
  }
}

function assertValidTypeScore(score: number, typeId: string): void {
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    throw new RangeError(`Geçersiz tür puanı (${typeId}): ${score}. Puan 1 ile 5 arasında olmalıdır.`);
  }
}
