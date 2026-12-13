// US 4.3.1 (T: cevaba bağlı soru akışını formda uygulama) – which questions of
// an evaluation form are shown, given the answers so far. Pure: the form, the
// answer schema and the server-side send all use it, so they always agree.
//
// The routing rules themselves live in features/question-routing/routing-rules.ts
// (US 1.2.2). This file only turns form answers into what those rules expect.

import { buildFormPath, type RoutingQuestion } from "@/features/question-routing/routing-rules";
import type { RaterType } from "@/lib/rater-types";

import type { EvaluationQuestion, FormAnswer, FormAnswers } from "./evaluation-form-types";

export type EvaluationFormPath = {
  /** Questions the rater sees, in form order. */
  shown: EvaluationQuestion[];
  /** Questions the routing skips: not shown, not required, not sent (AC2–AC4). */
  skippedIds: Set<string>;
};

/**
 * The form's questions are already this rater's relation only
 * (filterQuestionsForRater), so one relation stands for all of them here.
 * Every rule between two of these questions is then applied, and a rule whose
 * target is not in this form falls back to the default order, the same as
 * routing-rules does for a real relation.
 */
const FORM_RELATION: RaterType = "self";

function toRoutingQuestion(question: EvaluationQuestion): RoutingQuestion {
  return {
    id: question.id,
    position: question.position,
    questionType: question.question_type,
    relations: [FORM_RELATION],
    options: question.options.map((option) => ({
      id: option.id,
      nextQuestionId: option.next_question_id,
      endsForm: option.ends_form,
    })),
  };
}

/** The chosen option, if the answer is one; "Değerlendiremiyorum" or text is null. */
function chosenOptionId(answer: FormAnswer | undefined): string | null {
  return answer?.kind === "option" ? answer.optionId : null;
}

/** Shown and skipped questions for these answers (AC2). */
export function evaluationFormPath(
  questions: readonly EvaluationQuestion[],
  answers: FormAnswers,
): EvaluationFormPath {
  const chosen = new Map<string, string | null>();
  for (const question of questions) {
    if (answers[question.id] !== undefined) chosen.set(question.id, chosenOptionId(answers[question.id]));
  }

  const { shown, skipped } = buildFormPath(questions.map(toRoutingQuestion), FORM_RELATION, chosen);
  const byId = new Map(questions.map((question) => [question.id, question]));
  return {
    shown: shown.flatMap((id) => byId.get(id) ?? []),
    skippedIds: new Set(skipped),
  };
}

/** Only the answers of shown questions: what is validated and sent (AC3, AC4). */
export function shownAnswers(questions: readonly EvaluationQuestion[], answers: FormAnswers): FormAnswers {
  const result: FormAnswers = {};
  for (const question of evaluationFormPath(questions, answers).shown) {
    if (answers[question.id] !== undefined) result[question.id] = answers[question.id];
  }
  return result;
}
