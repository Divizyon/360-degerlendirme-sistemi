// Sprint wizard: a multiple choice bank question with an unscored option makes periods that
// are created but cannot start (question-order/start-readiness). "Formları gönder" says so
// before anything is created. "Taslak kaydet" stays open: scores can be given per period.

import { parseStoredOptions } from "@/features/question-bank/schemas";

export function hasMissingScore(questionType: string, storedOptions: unknown): boolean {
  if (questionType !== "multiple_choice") return false;
  const options = parseStoredOptions(storedOptions);
  return options.length === 0 || options.some((option) => option.score === null);
}

/** Why the forms cannot be sent, or null. `questionIds` are the questions the periods get. */
export function unscoredSendBlocker(
  pool: readonly { id: string; body?: string; missingScore?: boolean }[],
  questionIds: readonly string[],
): string | null {
  const asked = new Set(questionIds);
  const unscored = pool.filter((question) => question.missingScore && asked.has(question.id));
  if (unscored.length === 0) return null;
  const names = unscored.map((question) => `«${question.body ?? "soru"}»`).join(", ");
  return `Puanı girilmemiş seçenekli soru var: ${names}. Bu haliyle formlar gönderilemez; soruyu çıkarın ya da taslak kaydedip dönemin Puanlama sayfasından puan verin.`;
}
