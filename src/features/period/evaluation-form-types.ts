// US 1.5.1 – types used by the evaluation form, derived from the generated
// database types (src/types/database.ts, never edited by hand).
import type { Database } from "@/types/database";

/** deg360.question_type */
export type QuestionType = Database["deg360"]["Enums"]["question_type"];

/** deg360.period_questions Row */
type PeriodQuestionRow = Database["deg360"]["Tables"]["period_questions"]["Row"];

/** deg360.question_options Row */
type QuestionOptionRow = Database["deg360"]["Tables"]["question_options"]["Row"];

/**
 * An option row of a question: the choices of a multiple choice or true/false
 * question, or the 1–5 rows of a scale question (`score` is the point).
 * `next_question_id` and `ends_form` are the option's routing rule (US 1.2.2):
 * which question comes after this answer, or that the form ends here.
 */
export type EvaluationOption = Pick<
  QuestionOptionRow,
  "id" | "label" | "position" | "score" | "next_question_id" | "ends_form"
>;

/** A question as the form needs it. */
export type EvaluationQuestion = Pick<
  PeriodQuestionRow,
  "id" | "body" | "position" | "question_type"
> & {
  /** Rows from question_options. A scale question has 1–5 rows; open ended has none. */
  options: EvaluationOption[];
  /** Competency of the question (prototype tag); absent or null when not read or not set. */
  competencyName?: string | null;
};

/** Question types that get a score and are required (scale, multiple choice, true/false). */
export const SCORED_QUESTION_TYPES = ["scale", "multiple_choice", "true_false"] as const;

export type ScoredQuestionType = (typeof SCORED_QUESTION_TYPES)[number];

export function isScoredQuestion(type: QuestionType): type is ScoredQuestionType {
  return (SCORED_QUESTION_TYPES as readonly QuestionType[]).includes(type);
}

/**
 * A scale question is always 1–5. Its points are stored as option rows
 * (question_options, score 1–5); the answer is saved as that option's id.
 */
export const SCALE_MIN = 1;
export const SCALE_MAX = 5;

/** Not stored as an option; the form adds it to every scored question. */
export const CANNOT_EVALUATE_LABEL = "Değerlendiremiyorum";

/**
 * One answer in the form. Same idea as `Answer` in the result calculation
 * (features/results/calculate-results.ts), with one difference: a multiple
 * choice or true/false answer keeps the chosen option's id (responses.option_id),
 * so the server can check it belongs to the question and read its score.
 * A scale answer keeps the score; the server saves it as the option with that
 * score.
 */
export type FormAnswer =
  | { kind: "score"; value: number } // scale, 1–5 (saved as the option with this score)
  | { kind: "option"; optionId: string } // multiple choice, true/false
  | { kind: "cannotEvaluate" }
  | { kind: "text"; text: string }; // open ended

/** Form values: question id → answer. An unanswered question is undefined. */
export type FormAnswers = Record<string, FormAnswer | undefined>;
