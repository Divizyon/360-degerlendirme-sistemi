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
 * One problem found in the file. "error" rows are not imported;
 * "warning" rows are skipped with a note (e.g. duplicates).
 * `rowNumber` is null when the problem is about the whole file.
 */
export type ImportIssue = {
  rowNumber: number | null;
  column: string | null;
  message: string;
  severity: "error" | "warning";
};

export type ReadImportResult =
  | { ok: true; table: ImportTable }
  | { ok: false; issues: ImportIssue[] };
