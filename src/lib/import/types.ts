// Shared types for CSV/XLSX imports (ADR-0012).
// Every import (questions, baseline inventory, peer evaluations) uses these.

/** Limits are set by each import; this module has no defaults on purpose. */
export type ImportLimits = {
  maxFileSizeBytes: number;
  maxRows: number;
};

/** A file as the server received it from Storage. */
export type ImportFile = {
  name: string;
  bytes: ArrayBuffer | Uint8Array;
};

/**
 * One data row. `rowNumber` is the row number the user sees in Excel
 * (the header is row 1, so the first data row is row 2).
 */
export type ImportRow = {
  rowNumber: number;
  cells: Record<string, string>;
};

/** Header labels in file order and the non-empty data rows. */
export type ImportTable = {
  headers: string[];
  rows: ImportRow[];
};

/**
 * Why a row was not imported, with the same names as deg360.import_row_status:
 * - unmatched: a person or competency was not found; can be fixed by matching by hand (US 2.4.4).
 * - invalid: a value is wrong or missing; the file has to be fixed.
 */
export type ImportProblem = "unmatched" | "invalid";

/** Which kind of field was left empty (US 2.4.2 AC2). */
export type MissingField = "required" | "optional";

/**
 * One problem found in the file. "error" rows are not imported;
 * "warning" rows are skipped with a note (e.g. duplicates);
 * "info" rows are imported and only listed (e.g. an empty optional field).
 * `rowNumber` is null when the problem is about the whole file.
 */
export type ImportIssue = {
  rowNumber: number | null;
  column: string | null;
  message: string;
  severity: "error" | "warning" | "info";
  /** The row's status for deg360.import_rows. Set on "error" issues from validateRows. */
  problem?: ImportProblem;
  /** Set when the issue is an empty cell. */
  missing?: MissingField;
};

export type ReadImportResult =
  | { ok: true; table: ImportTable }
  | { ok: false; issues: ImportIssue[] };
