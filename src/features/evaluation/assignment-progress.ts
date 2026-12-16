// T: [Tasarım Uyum 10] "Devam ediyor (3/8 soru)" – how many questions of a task
// in progress are answered. Pure: uses the same rules as the evaluation form,
// so the count matches what the rater sees (questions skipped by the answer
// routing of US 4.3.1 are not counted).

import {
  buildInitialAnswers,
  buildQuestions,
  filterQuestionsForRater,
  type FormOptionRow,
  type FormQuestionRow,
  type FormResponseRow,
} from "@/features/period/evaluation-form-data";
import { evaluationFormPath } from "@/features/period/evaluation-form-path";
import type { AssignmentProgress } from "@/lib/status-labels";
import type { Database } from "@/types/database";

type DbRaterType = Database["deg360"]["Enums"]["rater_type"];

/**
 * Answered and total questions of one task. Total is the questions shown on
 * the form for these answers; answered is the shown questions with a saved
 * answer ("Değerlendiremiyorum" counts as an answer).
 */
export function computeAssignmentProgress(
  raterType: DbRaterType,
  questionRows: readonly FormQuestionRow[],
  optionRows: readonly FormOptionRow[],
  responses: readonly FormResponseRow[],
): AssignmentProgress {
  const raterQuestions = filterQuestionsForRater(questionRows, raterType);
  const questionIds = new Set(raterQuestions.map((question) => question.id));
  const questions = buildQuestions(
    raterQuestions,
    optionRows.filter((option) => questionIds.has(option.period_question_id)),
  );
  const answers = buildInitialAnswers(questions, responses);
  const { shown } = evaluationFormPath(questions, answers);

  return {
    answered: shown.filter((question) => answers[question.id] !== undefined).length,
    total: shown.length,
  };
}
