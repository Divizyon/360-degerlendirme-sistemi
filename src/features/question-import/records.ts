// US 1.2.6 – turns preview rows into rows for deg360.period_questions and
// deg360.question_options. Pure: the caller writes them after approval.
//
// Not written yet: the relations of a question. The database has no relation
// field (it has 4 rater types, the user stories need 6). Until the field is
// added, questions must not be saved, or they could reach the wrong raters.
import type { ValidRow } from "@/lib/import/validate-rows";
import type { Database } from "@/types/database";

import type { QuestionRow } from "./schemas";

type Tables = Database["deg360"]["Tables"];
export type PeriodQuestionInsert = Tables["period_questions"]["Insert"];
export type QuestionOptionInsert = Tables["question_options"]["Insert"];

export type QuestionRecords = {
  questions: PeriodQuestionInsert[];
  options: QuestionOptionInsert[];
};

export type BuildRecordsInput = {
  periodId: string;
  rows: ValidRow<QuestionRow>[];
  /** Positions of the questions already in the period. */
  existingPositions: number[];
  /** Ids are made here so options can point to their question in one write. */
  newId?: () => string;
};

/**
 * New questions go after the existing ones, in file order.
 * Only multiple choice questions get option rows; a scale question is always
 * 1–5 and "Değerlendiremiyorum" is not stored as an option.
 */
export function buildQuestionRecords({
  periodId,
  rows,
  existingPositions,
  newId = () => crypto.randomUUID(),
}: BuildRecordsInput): QuestionRecords {
  const start = existingPositions.length === 0 ? 1 : Math.max(...existingPositions) + 1;
  const questions: PeriodQuestionInsert[] = [];
  const options: QuestionOptionInsert[] = [];

  rows.forEach(({ data }, index) => {
    const id = newId();
    questions.push({
      id,
      period_id: periodId,
      body: data.body,
      question_type: data.questionType,
      competency_id: data.competencyId,
      position: start + index,
    });

    if (data.questionType !== "multiple_choice") return;
    data.options.forEach((option, optionIndex) => {
      options.push({
        period_question_id: id,
        label: option.label,
        score: option.score,
        position: optionIndex + 1,
      });
    });
  });

  return { questions, options };
}
