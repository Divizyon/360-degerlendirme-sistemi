// US 1.2.6 – turns the checked rows into the rows to write. Pure: no database.
//
//   question_bank      – when there is no period, or "Soru havuzuna da kaydet" is on
//   period_questions   – when a period is chosen; linked to its bank question
//   question_options   – options of the period questions: multiple choice as
//                        written, scale 1–5 (same as adding a question by hand)
//   import_rows        – the rows that were not added, with their issues (ADR-0012)
//
// The row types are stricter than the generated Insert types (every column
// this import fills is required); RowTypeChecks below keeps them in line.
import { SCALE_OPTIONS } from "@/features/period-question/schemas";
import type { ImportIssue, ImportRow } from "@/lib/import/types";
import type { ValidRow } from "@/lib/import/validate-rows";
import type { Database } from "@/types/database";

import { duplicateKey } from "./duplicates";
import type { ImportOption, ImportQuestionType, QuestionRow, RaterType } from "./schemas";

export type BankQuestionInsert = {
  id: string;
  body: string;
  competency_id: string;
  question_type: ImportQuestionType;
  rater_types: RaterType[];
  /** Multiple choice options as [{ label, score }]; [] for other types. */
  options: ImportOption[];
  created_by: string;
};

export type PeriodQuestionInsert = {
  id: string;
  period_id: string;
  bank_question_id: string | null;
  body: string;
  competency_id: string;
  question_type: ImportQuestionType;
  rater_types: RaterType[];
  position: number;
};

export type QuestionOptionInsert = {
  period_question_id: string;
  label: string;
  score: number;
  position: number;
};

export type ImportRowInsert = {
  import_id: string;
  row_number: number;
  status: "invalid" | "unmatched" | "skipped";
  raw: Record<string, string>;
  issues: { column: string | null; message: string }[];
};

type Tables = Database["deg360"]["Tables"];
/** Fails to compile when a row type no longer fits its table. */
type Fits<Row extends Insert, Insert> = Row;
export type RowTypeChecks = [
  Fits<BankQuestionInsert, Tables["question_bank"]["Insert"]>,
  Fits<PeriodQuestionInsert, Tables["period_questions"]["Insert"]>,
  Fits<QuestionOptionInsert, Tables["question_options"]["Insert"]>,
  Fits<ImportRowInsert, Tables["import_rows"]["Insert"]>,
];

/** A bank question that is already there; a new period question links to it. */
export type ExistingBankQuestion = { id: string; body: string; competencyId: string };

export type QuestionSavePlan = {
  bankQuestions: BankQuestionInsert[];
  periodQuestions: PeriodQuestionInsert[];
  options: QuestionOptionInsert[];
};

export type BuildSavePlanInput = {
  /** null: the questions go to the question bank only. */
  periodId: string | null;
  /** "Soru havuzuna da kaydet"; ignored when there is no period. */
  saveToBank: boolean;
  rows: ValidRow<QuestionRow>[];
  /** Positions of the questions already in the period. */
  existingPositions: number[];
  /** Bank questions, to link instead of saving the same question twice. */
  existingBank: ExistingBankQuestion[];
  userId: string;
  /** Ids are made here so rows can point to each other in one write. */
  newId?: () => string;
};

export function buildQuestionSavePlan({
  periodId,
  saveToBank,
  rows,
  existingPositions,
  existingBank,
  userId,
  newId = () => crypto.randomUUID(),
}: BuildSavePlanInput): QuestionSavePlan {
  const toBank = periodId === null || saveToBank;
  const bankIdByKey = new Map(
    existingBank.map((question) => [duplicateKey(question.body, question.competencyId), question.id]),
  );
  const start = existingPositions.length === 0 ? 1 : Math.max(...existingPositions) + 1;
  const plan: QuestionSavePlan = { bankQuestions: [], periodQuestions: [], options: [] };

  rows.forEach(({ data }, index) => {
    const multipleChoice = data.questionType === "multiple_choice";
    let bankQuestionId: string | null = null;

    if (toBank) {
      const key = duplicateKey(data.body, data.competencyId);
      bankQuestionId = bankIdByKey.get(key) ?? null;
      if (bankQuestionId === null) {
        bankQuestionId = newId();
        bankIdByKey.set(key, bankQuestionId);
        plan.bankQuestions.push({
          id: bankQuestionId,
          body: data.body,
          competency_id: data.competencyId,
          question_type: data.questionType,
          rater_types: data.raterTypes,
          options: multipleChoice ? data.options : [],
          created_by: userId,
        });
      }
    }

    if (periodId === null) return;

    const id = newId();
    plan.periodQuestions.push({
      id,
      period_id: periodId,
      bank_question_id: bankQuestionId,
      body: data.body,
      competency_id: data.competencyId,
      question_type: data.questionType,
      rater_types: data.raterTypes,
      position: start + index,
    });

    // Scale: 1–5 with their scores, as US 1.2.1 stores them. Open-ended: none.
    // "Değerlendiremiyorum" is never stored; the form adds it.
    const options =
      data.questionType === "scale" ? SCALE_OPTIONS : multipleChoice ? data.options : [];
    options.forEach((option, optionIndex) => {
      plan.options.push({
        period_question_id: id,
        label: option.label,
        score: option.score,
        position: optionIndex + 1,
      });
    });
  });

  return plan;
}

/**
 * One import_rows row per row that was not added. A row with any error is
 * "invalid", or "unmatched" when every error is an unknown name; a duplicate
 * is "skipped". File-level issues have no row and are not written here.
 */
export function buildImportRows(
  importId: string,
  issues: readonly ImportIssue[],
  sourceRows: readonly ImportRow[],
): ImportRowInsert[] {
  const cellsByRow = new Map(sourceRows.map((row) => [row.rowNumber, row.cells]));
  const byRow = new Map<number, ImportIssue[]>();
  for (const issue of issues) {
    if (issue.rowNumber === null || issue.severity === "info") continue;
    byRow.set(issue.rowNumber, [...(byRow.get(issue.rowNumber) ?? []), issue]);
  }

  return [...byRow.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rowNumber, rowIssues]): ImportRowInsert => {
      const errors = rowIssues.filter((issue) => issue.severity === "error");
      const status =
        errors.length === 0
          ? "skipped"
          : errors.every((issue) => issue.problem === "unmatched")
            ? "unmatched"
            : "invalid";
      return {
        import_id: importId,
        row_number: rowNumber,
        status,
        raw: cellsByRow.get(rowNumber) ?? {},
        issues: rowIssues.map((issue) => ({ column: issue.column, message: issue.message })),
      };
    });
}
