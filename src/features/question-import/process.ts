// US 1.2.6 – turns an uploaded question file into a preview.
// read → validate each row → skip duplicates. Nothing is written here; the
// caller (Server Action) shows the preview and saves only after approval.
import "server-only";

import { readImportFile } from "@/lib/import/read-file";
import type { ImportFile, ImportIssue, ImportRow } from "@/lib/import/types";
import { validateRows, type ValidRow } from "@/lib/import/validate-rows";

import { type DuplicateScope, type ExistingQuestion, skipDuplicates } from "./duplicates";
import {
  type CompetencyRef,
  createQuestionRowSchema,
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMPORT_LIMITS,
  type QuestionRow,
} from "./schemas";

export type QuestionImportContext = {
  /** Competencies of the period's framework (deg360.competencies). */
  competencies: CompetencyRef[];
  /** Questions already in the period (or the bank when there is no period), for the duplicate check. */
  existing: ExistingQuestion[];
  /** Where `existing` comes from; only changes the warning text. Default "period". */
  existingIn?: DuplicateScope;
};

export type QuestionImportPreview =
  | {
      ok: true;
      /** Rows that will be added: valid and not duplicates. */
      rows: ValidRow<QuestionRow>[];
      /** Rows that cannot be added and why. */
      errors: ImportIssue[];
      /** Rows that were skipped as duplicates. */
      warnings: ImportIssue[];
      /** Data rows in the file (empty rows not counted). */
      totalRows: number;
      /** The file's rows as read; kept on the server for deg360.import_rows. */
      sourceRows: ImportRow[];
    }
  | {
      /** The file itself could not be read; no row was checked. */
      ok: false;
      errors: ImportIssue[];
    };

export async function processQuestionFile(
  file: ImportFile,
  context: QuestionImportContext,
): Promise<QuestionImportPreview> {
  const read = await readImportFile(file, QUESTION_IMPORT_LIMITS);
  if (!read.ok) return { ok: false, errors: read.issues };

  const validated = validateRows(
    read.table,
    QUESTION_IMPORT_COLUMNS,
    createQuestionRowSchema(context.competencies),
  );
  const { rows, warnings } = skipDuplicates(validated.valid, context.existing, context.existingIn);

  return {
    ok: true,
    rows,
    // validateRows also lists empty optional cells as "info". For questions the
    // only optional column is "Seçenekler", which is empty for every scale and
    // open-ended question, so those notes are not shown.
    errors: validated.issues.filter((issue) => issue.severity === "error"),
    warnings,
    totalRows: read.table.rows.length,
    sourceRows: read.table.rows,
  };
}
