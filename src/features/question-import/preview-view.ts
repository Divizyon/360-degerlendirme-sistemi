// US 1.2.6 AC3 – turns the checked file into what the preview screen shows.
// Plain data only, so it can go from the Server Action to the browser.
// Database values are shown with the template's Turkish labels.
import { type ImportIssueListData, toIssueListData } from "@/lib/import/issue-view";

import type { QuestionImportPreview } from "./process";
import { type CompetencyRef, QUESTION_TYPES, RELATIONS } from "./schemas";

/** Long files are not drawn in full; the counts above the table stay exact. */
export const MAX_PREVIEW_ROWS = 200;

export type QuestionPreviewRow = {
  rowNumber: number;
  body: string;
  questionType: string;
  competency: string;
  relations: string[];
  /** "Her zaman (5)"; empty for scale and open-ended questions. */
  options: string[];
};

export type QuestionPreviewView = {
  /** Data rows in the file; 0 when the file itself could not be read. */
  totalRows: number;
  /** Questions that will be added. */
  addCount: number;
  /** Rows that have at least one error. */
  errorRowCount: number;
  /** Rows skipped as duplicates. */
  skippedCount: number;
  /** The first MAX_PREVIEW_ROWS questions that will be added. */
  rows: QuestionPreviewRow[];
  issues: ImportIssueListData;
};

function reverse<T extends string>(table: Record<string, T>): Map<T, string> {
  return new Map(Object.entries(table).map(([label, value]) => [value, label]));
}

const questionTypeLabels = reverse(QUESTION_TYPES);
const relationLabels = reverse(RELATIONS);

export function toQuestionPreviewView(
  preview: QuestionImportPreview,
  competencies: readonly CompetencyRef[],
): QuestionPreviewView {
  if (!preview.ok) {
    return {
      totalRows: 0,
      addCount: 0,
      errorRowCount: 0,
      skippedCount: 0,
      rows: [],
      issues: toIssueListData(preview.errors),
    };
  }

  const competencyNames = new Map(competencies.map((competency) => [competency.id, competency.name]));
  const errorRows = new Set(preview.errors.map((issue) => issue.rowNumber).filter((row) => row !== null));

  return {
    totalRows: preview.totalRows,
    addCount: preview.rows.length,
    errorRowCount: errorRows.size,
    skippedCount: preview.warnings.length,
    rows: preview.rows.slice(0, MAX_PREVIEW_ROWS).map(({ rowNumber, data }) => ({
      rowNumber,
      body: data.body,
      questionType: questionTypeLabels.get(data.questionType) ?? data.questionType,
      competency: competencyNames.get(data.competencyId) ?? data.competencyId,
      relations: data.relations.map((relation) => relationLabels.get(relation) ?? relation),
      options: data.options.map((option) => `${option.label} (${option.score})`),
    })),
    issues: toIssueListData([...preview.errors, ...preview.warnings]),
  };
}
