// US 4.5.2 – which required questions are still unanswered after a send attempt.
// Pure function: the form passes the questions in the order they are shown and
// a way to read each question's error, from the browser check or the server.

import { REQUIRED_MESSAGE } from "./evaluation-answer-schemas";

/**
 * Ids of the questions whose error is "not answered", in the order given.
 * Other errors (e.g. text too long) are not counted as missing, and optional
 * open ended questions never get this error (AC4).
 */
export function missingQuestionIds(
  questions: readonly { id: string }[],
  errorMessageFor: (questionId: string) => string | undefined,
): string[] {
  return questions
    .filter((question) => errorMessageFor(question.id) === REQUIRED_MESSAGE)
    .map((question) => question.id);
}
