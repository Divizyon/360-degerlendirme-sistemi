// What the question page shows about routing (US 1.2.2 AC1, AC5).
// Pure functions, so the page and its tests share them.

import { checkRoute, type InvalidRoute, type RoutingQuestion } from "./routing-rules";

export type RouteTargetChoice = { id: string; label: string };

export type LabelledQuestion = RoutingQuestion & {
  body: string;
  /** The number shown in the question list (1..n); position may have gaps. */
  number?: number;
};

/** "4. Soru metni": the label of a question in lists and selects. */
export function questionLabel(question: { position: number; body: string; number?: number }): string {
  return `${question.number ?? question.position}. ${question.body}`;
}

/** The questions `source` may route to (AC2), in order. */
export function routeTargets(
  questions: readonly LabelledQuestion[],
  source: RoutingQuestion,
): RouteTargetChoice[] {
  return questions
    .toSorted((a, b) => a.position - b.position)
    .filter((target) => checkRoute(questions, source, target.id) === null)
    .map((target) => ({ id: target.id, label: questionLabel(target) }));
}

/** Option id → problem, for one question's invalid rules (AC5). */
export function invalidOptionsOf(
  invalidRoutes: readonly InvalidRoute[],
  questionId: string,
): Map<string, InvalidRoute["problem"]> {
  return new Map(
    invalidRoutes
      .filter((route) => route.questionId === questionId)
      .map((route) => [route.optionId, route.problem]),
  );
}

type ViewQuestion = {
  id: string;
  position: number;
  body: string;
  questionType: RoutingQuestion["questionType"];
  relations: RoutingQuestion["relations"];
  options: readonly { id: string; nextQuestionId: string | null; endsForm: boolean }[];
};

/** The question page's questions in the shape the routing rules use. */
export function toLabelledRoutingQuestions(questions: readonly ViewQuestion[]): LabelledQuestion[] {
  return questions
    .toSorted((a, b) => a.position - b.position)
    .map((question, index) => ({
      number: index + 1,
      id: question.id,
      position: question.position,
      body: question.body,
      questionType: question.questionType,
      relations: question.relations,
      options: question.options.map((option) => ({
        id: option.id,
        nextQuestionId: option.nextQuestionId,
        endsForm: option.endsForm,
      })),
    }));
}

/**
 * What the question list shows next to an option (AC5): where the form goes
 * after this answer. Null when the option has no rule (default order).
 */
export function routeSummary(
  questions: readonly LabelledQuestion[],
  option: { nextQuestionId: string | null; endsForm: boolean },
): string | null {
  if (option.endsForm) return "Formu bitirir";
  if (option.nextQuestionId === null) return null;
  const target = questions.find((question) => question.id === option.nextQuestionId);
  return target ? `${questionLabel(target)} sorusuna geçer` : "Geçersiz hedefe yönlendiriyor";
}
