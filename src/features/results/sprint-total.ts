// Sprint toplam puanı (US 3.1.2, T3.1.2-1 AC7). Saf fonksiyon: veritabanına bağlanmaz,
// yalnızca sunucuda çağrılır. Ara adımlarda yuvarlama yapılmaz; gösterimde formatScore kullanılır.
//
// Sprint toplamı, sprintteki katılımcıların bireysel genel puanlarının toplamıdır (PO kararı).
// Genel puanı oluşmayan katılımcı toplama ve ortalamaya girmez, sıfır da sayılmaz;
// ayrıca listelenir (PO kararı, 6 Aralık 2026). Gösterim T3.1.2-2'nin işidir.

import type { OverallScoreResult } from "./calculate-overall-score";

export type ParticipantOverallScore = {
  participantId: string;
  overall: OverallScoreResult;
};

export type SprintTotal = {
  /** Genel puanı oluşan katılımcıların puan toplamı. Hiç yoksa null. */
  total: number | null;
  /** Toplam ÷ toplama giren katılımcı sayısı. Hiç yoksa null. */
  average: number | null;
  /** Toplama giren katılımcı sayısı. */
  scoredCount: number;
  /** Genel puanı oluşmayan (eksik veri) katılımcılar. */
  missingParticipantIds: string[];
};

export function calculateSprintTotal(scores: readonly ParticipantOverallScore[]): SprintTotal {
  const seen = new Set<string>();
  const missingParticipantIds: string[] = [];
  let total = 0;
  let scoredCount = 0;

  for (const { participantId, overall } of scores) {
    if (seen.has(participantId)) {
      throw new RangeError(`Aynı katılımcı birden fazla kez verildi: ${participantId}.`);
    }
    seen.add(participantId);

    if (overall.status === "missingData") {
      missingParticipantIds.push(participantId);
      continue;
    }
    total += overall.score;
    scoredCount += 1;
  }

  return {
    total: scoredCount === 0 ? null : total,
    average: scoredCount === 0 ? null : total / scoredCount,
    scoredCount,
    missingParticipantIds,
  };
}
