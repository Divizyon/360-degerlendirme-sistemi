// Sprint toplam puanı (US 3.1.2, T3.1.2-1 AC7). Saf fonksiyon: veritabanına bağlanmaz,
// yalnızca sunucuda çağrılır. Ara adımlarda yuvarlama yapılmaz; gösterimde formatScore kullanılır.
//
// Sprint toplamı, sprintteki katılımcıların bireysel genel puanlarının toplamıdır (PO kararı).
// Genel puanı oluşmayan katılımcı toplama ve ortalamaya girmez, sıfır da sayılmaz;
// ayrıca listelenir (PO kararı, 6 Aralık 2026). Gösterim T3.1.2-2'nin işidir.
// 3'ten az akranın değerlendirmeyi tamamladığı katılımcı da toplama ve ortalamaya girmez;
// genel puanı yine hesaplanır ve saklanır (AC8, PO 10 Aralık 2026).

import type { OverallScoreResult } from "./calculate-overall-score";
import { MIN_ANONYMOUS_RATER_COUNT } from "./result-rows";

export type ParticipantOverallScore = {
  participantId: string;
  overall: OverallScoreResult;
  /** Katılımcıyı değerlendirmeyi tamamlayan akran (teammate) sayısı. */
  completedPeerCount: number;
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
  /** Genel puanı olan ama 3'ten az akranın tamamladığı, toplama girmeyen katılımcılar. */
  belowPeerThresholdParticipantIds: string[];
};

export function calculateSprintTotal(scores: readonly ParticipantOverallScore[]): SprintTotal {
  const seen = new Set<string>();
  const missingParticipantIds: string[] = [];
  const belowPeerThresholdParticipantIds: string[] = [];
  let total = 0;
  let scoredCount = 0;

  for (const { participantId, overall, completedPeerCount } of scores) {
    if (seen.has(participantId)) {
      throw new RangeError(`Aynı katılımcı birden fazla kez verildi: ${participantId}.`);
    }
    seen.add(participantId);

    if (overall.status === "missingData") {
      missingParticipantIds.push(participantId);
      continue;
    }
    if (completedPeerCount < MIN_ANONYMOUS_RATER_COUNT) {
      belowPeerThresholdParticipantIds.push(participantId);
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
    belowPeerThresholdParticipantIds,
  };
}
