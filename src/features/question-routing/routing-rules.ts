// Answer-based question routing (US 1.2.2, T1.2.2-01).
// Pure functions: no database, no session. The Server Action (save-route.ts),
// the question page (load-questions.ts) and later the answer form (US 1.5.1)
// and the start check (T1.2.8-01) all use these rules.
//
// How a rule is stored: question_options.next_question_id and ends_form. An
// option of a multiple choice question either points to a later question of
// the same period, or ends the form ("Formu bitir", ends_form = true; then
// next_question_id is empty, the database checks this). Neither means
// "no rule": the form goes on in the default order.
//
// A rule is not tied to one relation in the database. It applies in every
// relation (rater_type) that both the source and the target question have
// (AC2, AC3). In a relation the target does not have, the form goes on in the
// default order.

import type { RaterType } from "@/lib/rater-types";

export type RoutingOption = {
  id: string;
  /** question_options.next_question_id; null = no rule (or the form ends). */
  nextQuestionId: string | null;
  /** question_options.ends_form: choosing this option ends the form (AC1). */
  endsForm: boolean;
};

export type RoutingQuestion = {
  id: string;
  position: number;
  questionType: "scale" | "multiple_choice" | "open_ended" | "true_false";
  relations: readonly RaterType[];
  options: readonly RoutingOption[];
};

/** Why a rule cannot be saved, or why a saved rule is no longer valid (AC2, AC5). */
export type RouteProblem =
  | "source_not_multiple_choice"
  | "target_missing"
  | "target_is_source"
  | "target_not_after"
  | "no_shared_relation";

export type InvalidRoute = {
  questionId: string;
  optionId: string;
  /** Null when the invalid rule is "end the form". */
  targetQuestionId: string | null;
  problem: RouteProblem;
};

/**
 * Checks one rule: `source` routes to the question with id `targetId` (AC2).
 * Returns null when the rule is valid.
 *
 * "Later" is checked with `position`, so a rule can never point back. That
 * also means a rule can never make a loop.
 */
export function checkRoute(
  questions: readonly RoutingQuestion[],
  source: RoutingQuestion,
  targetId: string,
): RouteProblem | null {
  if (source.questionType !== "multiple_choice") return "source_not_multiple_choice";
  if (targetId === source.id) return "target_is_source";

  const target = questions.find((question) => question.id === targetId);
  if (!target) return "target_missing";
  if (target.position <= source.position) return "target_not_after";
  if (sharedRelations(source, target).length === 0) return "no_shared_relation";
  return null;
}

/**
 * Checks an "end the form" rule on `source` (AC1). Only multiple choice
 * questions have rules. Returns null when the rule is valid.
 */
export function checkEndRoute(source: RoutingQuestion): RouteProblem | null {
  return source.questionType === "multiple_choice" ? null : "source_not_multiple_choice";
}

/**
 * Every saved rule that is no longer valid, for example after the questions
 * were reordered (T1.2.8-01), or a relation was removed from a question
 * (T1.2.7-01). These rules are not deleted; they are shown and block the
 * start of the period until fixed or removed (AC5).
 */
export function findInvalidRoutes(questions: readonly RoutingQuestion[]): InvalidRoute[] {
  const invalid: InvalidRoute[] = [];
  for (const question of sortByPosition(questions)) {
    for (const option of question.options) {
      if (option.endsForm) {
        const problem = checkEndRoute(question);
        if (problem) {
          invalid.push({ questionId: question.id, optionId: option.id, targetQuestionId: null, problem });
        }
        continue;
      }
      if (option.nextQuestionId === null) continue;
      const problem = checkRoute(questions, question, option.nextQuestionId);
      if (problem) {
        invalid.push({
          questionId: question.id,
          optionId: option.id,
          targetQuestionId: option.nextQuestionId,
          problem,
        });
      }
    }
  }
  return invalid;
}

/** The relations in which a rule from `source` to `target` is applied (AC3). */
export function sharedRelations(source: RoutingQuestion, target: RoutingQuestion): RaterType[] {
  return source.relations.filter((relation) => target.relations.includes(relation));
}

/** The questions of one relation's form, in the default order. */
export function questionsForRelation(
  questions: readonly RoutingQuestion[],
  relation: RaterType,
): RoutingQuestion[] {
  return sortByPosition(questions).filter((question) => question.relations.includes(relation));
}

/**
 * The question that comes after `currentId` in the form of `relation` (AC3).
 * `chosenOptionId` is the answer to the current question; null means no
 * option was chosen ("Değerlendiremiyorum" or not a multiple choice question).
 *
 * An option that ends the form returns null. A valid rule whose target is in
 * this relation's form wins; otherwise the next question in the default order.
 * Returns null at the end of the form.
 */
export function nextQuestionId(
  questions: readonly RoutingQuestion[],
  relation: RaterType,
  currentId: string,
  chosenOptionId: string | null,
): string | null {
  const form = questionsForRelation(questions, relation);
  const index = form.findIndex((question) => question.id === currentId);
  if (index === -1) return null;
  const current = form[index];

  const option =
    chosenOptionId === null
      ? undefined
      : current.options.find((candidate) => candidate.id === chosenOptionId);

  // "Formu bitir" (AC1): no question comes after this one.
  if (option?.endsForm && checkEndRoute(current) === null) return null;

  const targetId = option?.nextQuestionId ?? null;

  // An invalid rule is never applied; the form uses the default order (AC2, AC5).
  if (targetId !== null && checkRoute(questions, current, targetId) === null) {
    if (form.some((question) => question.id === targetId)) return targetId;
  }

  return form[index + 1]?.id ?? null;
}

export type FormPath = {
  /** Questions the rater sees, in order. */
  shown: string[];
  /**
   * Questions of this relation that the routing skips. They are not required
   * and are left out of the score, not counted as zero (AC4).
   */
  skipped: string[];
};

/**
 * Walks the form of `relation` with the answers given so far (AC3, AC4).
 * `answers` maps a question id to the chosen option id (null for
 * "Değerlendiremiyorum" or a question without options). A question without an
 * answer yet is shown, and the walk goes on in the default order after it, so
 * the rater sees what is still ahead.
 */
export function buildFormPath(
  questions: readonly RoutingQuestion[],
  relation: RaterType,
  answers: ReadonlyMap<string, string | null>,
): FormPath {
  const form = questionsForRelation(questions, relation);
  const shown: string[] = [];
  let currentId: string | null = form[0]?.id ?? null;

  // Each step moves to a later position, so the walk always ends; the guard
  // only protects against bad data.
  while (currentId !== null && shown.length < form.length) {
    shown.push(currentId);
    currentId = nextQuestionId(questions, relation, currentId, answers.get(currentId) ?? null);
  }

  const onPath = new Set(shown);
  return {
    shown,
    skipped: form.filter((question) => !onPath.has(question.id)).map((question) => question.id),
  };
}

/**
 * Answers that must be removed after an answer changed (AC4): answers to
 * questions that the new path skips.
 */
export function answersToClear(
  questions: readonly RoutingQuestion[],
  relation: RaterType,
  answers: ReadonlyMap<string, string | null>,
): string[] {
  const { skipped } = buildFormPath(questions, relation, answers);
  return skipped.filter((questionId) => answers.has(questionId));
}

function sortByPosition(questions: readonly RoutingQuestion[]): RoutingQuestion[] {
  return questions.toSorted((a, b) => a.position - b.position);
}
