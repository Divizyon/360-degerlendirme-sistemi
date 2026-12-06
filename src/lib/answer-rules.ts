// Rules for the text of an answer (US 1.2.1 AC5). Shared by the question page
// (which shows the limit) and the code that saves answers (which enforces it).
// User-facing messages are Turkish (ADR-0007).

/** An open ended answer is this many characters or fewer (AC5). */
export const OPEN_ENDED_MAX_LENGTH = 600;

export const ANSWER_TEXT_MESSAGES = {
  tooLong: `Cevap ${OPEN_ENDED_MAX_LENGTH} karakter veya daha az olmalıdır.`,
  notAllowed: "Bu soruya metin cevap yazılamaz.",
} as const;

export type AnswerQuestionType = "scale" | "multiple_choice" | "open_ended" | "true_false";

export type AnswerTextResult =
  | { ok: true; text: string | null }
  | { ok: false; message: string };

/**
 * Counts characters the way the database does (char_length counts code
 * points), so an emoji is one character, not two.
 */
export function countCharacters(value: string): number {
  return [...value].length;
}

/**
 * Checks and cleans the text of an answer:
 * - Spaces at the start and end are dropped and not counted; empty text is null.
 * - Open ended: 600 characters or fewer.
 * - Scale and multiple choice have no text box, so text is refused.
 * - true_false is not in the acceptance criteria and is left as it is.
 */
export function checkAnswerText(
  questionType: AnswerQuestionType,
  text: string | null | undefined,
): AnswerTextResult {
  const cleaned = text?.trim() ?? "";
  const value = cleaned === "" ? null : cleaned;

  if (questionType === "open_ended" && value !== null && countCharacters(value) > OPEN_ENDED_MAX_LENGTH) {
    return { ok: false, message: ANSWER_TEXT_MESSAGES.tooLong };
  }
  if ((questionType === "scale" || questionType === "multiple_choice") && value !== null) {
    return { ok: false, message: ANSWER_TEXT_MESSAGES.notAllowed };
  }
  return { ok: true, text: value };
}
