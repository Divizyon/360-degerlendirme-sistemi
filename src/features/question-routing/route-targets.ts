// What the question page shows about routing (US 1.2.2 AC1, AC5).
// Pure functions, so the page and its tests share them.

import { checkRoute, type InvalidRoute, type RoutingQuestion } from "./routing-rules";

export type RouteTargetChoice = { id: string; label: string };

type LabelledQuestion = RoutingQuestion & { body: string };

/** "4. Soru metni": the label of a question in lists and selects. */
export function questionLabel(question: { position: number; body: string }): string {
  return `${question.position}. ${question.body}`;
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
