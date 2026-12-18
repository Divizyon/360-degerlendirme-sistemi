// "Sonuçlarım" ekranındaki puan özeti. Saf hesap: yalnızca katılımcıya gösterilen genel dönem puanları girer.
// Gizli (akranda yeterli yanıt yok) ya da hesaplanmamış dönem ortalamaya girmez.
import type { MyOverallScore } from "./my-period-scores";

export type MyResultsSummary = {
  average: number;
  /** Ortalamaya giren dönem sayısı. */
  scoredCount: number;
  highest: number;
  /** En yeni dönemin puanı; o dönemin puanı gösterilmiyorsa null. */
  latest: number | null;
  /** En yeni dönem − bir önceki dönem; ikisinden biri gösterilmiyorsa null. */
  change: number | null;
};

// Fark, ekranda görünen (bir ondalıklı) puanlardan hesaplanır; yoksa 4,3 ile 3,9 arasında 0,3 görünebilir.
const toTenths = (score: number) => Math.round((score + Number.EPSILON) * 10);

/** `overallScores` dönem sırasındadır: yeniden eskiye. Gösterilecek puan yoksa null döner. */
export function buildMyResultsSummary(
  overallScores: readonly (MyOverallScore | undefined)[],
): MyResultsSummary | null {
  const values = overallScores.map((overall) => (overall?.status === "scored" ? overall.score : null));
  const scored = values.filter((value): value is number => value !== null);
  if (scored.length === 0) return null;

  const latest = values[0] ?? null;
  const previous = values[1] ?? null;
  return {
    average: scored.reduce((sum, value) => sum + value, 0) / scored.length,
    scoredCount: scored.length,
    highest: Math.max(...scored),
    latest,
    change: latest !== null && previous !== null ? (toTenths(latest) - toTenths(previous)) / 10 : null,
  };
}
