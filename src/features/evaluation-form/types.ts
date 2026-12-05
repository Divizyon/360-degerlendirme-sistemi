// TODO(US-1.5.1): src/types/database.ts dev'e girince bu tipler oradan türetilecek.
//
// US 1.5.1 – types used by the evaluation form. The Row types below copy the
// field names of deg360.period_questions and deg360.question_options one to
// one, so switching to `Database["deg360"]["Tables"][...]["Row"]` later only
// changes this block.

/** deg360.question_type */
export type QuestionType = "multiple_choice" | "open_ended" | "true_false" | "scale";

/** deg360.period_questions Row */
type PeriodQuestionRow = {
  bank_question_id: string | null;
  body: string;
  competency_id: string;
  created_at: string;
  default_next_question_id: string | null;
  id: string;
  period_id: string;
  position: number;
  question_type: QuestionType;
};

/** deg360.question_options Row */
type QuestionOptionRow = {
  id: string;
  label: string;
  next_question_id: string | null;
  period_question_id: string;
  position: number;
  score: number | null;
};

/** An option shown under a multiple choice or true/false question. */
export type EvaluationOption = Pick<QuestionOptionRow, "id" | "label" | "position" | "score">;

/** A question as the form needs it. */
export type EvaluationQuestion = Pick<
  PeriodQuestionRow,
  "id" | "body" | "position" | "question_type"
> & {
  /** Rows from question_options. Empty for scale and open ended questions. */
  options: EvaluationOption[];
};

/** Question types that get a score and are required (scale, multiple choice, true/false). */
export const SCORED_QUESTION_TYPES = ["scale", "multiple_choice", "true_false"] as const;

export type ScoredQuestionType = (typeof SCORED_QUESTION_TYPES)[number];

export function isScoredQuestion(type: QuestionType): type is ScoredQuestionType {
  return (SCORED_QUESTION_TYPES as readonly QuestionType[]).includes(type);
}

/** A scale question is always 1–5 and has no option rows. */
export const SCALE_MIN = 1;
export const SCALE_MAX = 5;

/** Not stored as an option; the form adds it to every scored question. */
export const CANNOT_EVALUATE_LABEL = "Değerlendiremiyorum";

/**
 * One answer in the form. Same idea as `Answer` in the result calculation
 * (features/results/calculate-results.ts), with one difference: a multiple
 * choice or true/false answer keeps the chosen option's id (responses.option_id),
 * so the server can check it belongs to the question and read its score.
 */
export type FormAnswer =
  | { kind: "score"; value: number } // scale, 1–5
  | { kind: "option"; optionId: string } // multiple choice, true/false
  | { kind: "cannotEvaluate" }
  | { kind: "text"; text: string }; // open ended

/** Form values: question id → answer. An unanswered question is undefined. */
export type FormAnswers = Record<string, FormAnswer | undefined>;
