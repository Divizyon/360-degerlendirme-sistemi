// Reads and validates an import file without writing anything (ADR-0012).
// The same check runs twice: for the preview, and again when the user saves,
// because the server never trusts a preview result sent back by the browser.
//
// Each import passes its own columns and row schema (they may be built at
// runtime, e.g. the inventory's columns come from its item list).
import "server-only";

import type { z } from "zod";

import { readImportFile } from "./read-file";
import type { ImportFile, ImportIssue, ImportLimits, ImportTable } from "./types";
import { type ImportColumns, validateRows } from "./validate-rows";

export type ImportSpec<Key extends string, T> = {
  limits: ImportLimits;
  columns: ImportColumns<Key>;
  schema: z.ZodType<T>;
};

/**
 * A row that passed the schema: parsed data plus the cells as read from the file
 * (the reader only trims spaces around each cell; see table.ts).
 */
export type CheckedRow<T> = {
  rowNumber: number;
  data: T;
  cells: Record<string, string>;
};

export type ImportCheck<T> =
  /** The file cannot be imported at all (unreadable, too big, a required column is missing). */
  | { ok: false; issues: ImportIssue[] }
  | {
      ok: true;
      table: ImportTable;
      /** Rows the import can save. */
      valid: CheckedRow<T>[];
      /** Row problems and notes, for the issue list and import_rows. */
      issues: ImportIssue[];
    };

/** Problems that stop the whole file: about the file itself or about its header row. */
function isFileLevel(issue: ImportIssue): boolean {
  return issue.rowNumber === null || issue.rowNumber === 1;
}

export async function checkImportFile<Key extends string, T>(
  file: ImportFile,
  spec: ImportSpec<Key, T>,
): Promise<ImportCheck<T>> {
  const read = await readImportFile(file, spec.limits);
  if (!read.ok) return { ok: false, issues: read.issues };

  const { valid, issues } = validateRows(read.table, spec.columns, spec.schema);
  const fileLevel = issues.filter((issue) => issue.severity === "error" && isFileLevel(issue));
  if (fileLevel.length > 0) return { ok: false, issues: fileLevel };

  const cellsByRow = new Map(read.table.rows.map((row) => [row.rowNumber, row.cells]));
  return {
    ok: true,
    table: read.table,
    valid: valid.map((row) => ({ ...row, cells: cellsByRow.get(row.rowNumber) ?? {} })),
    issues,
  };
}
