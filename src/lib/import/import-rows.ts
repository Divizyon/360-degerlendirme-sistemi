// Turns a validated file into deg360.import_rows (ADR-0012, US 2.4.x).
// Pure: the Server Action writes what this returns.
//
// Every data row is kept, not only the ones with problems: an imported
// response points back to its row (responses.import_row_id), and US 2.4.4
// corrects rows in place. Problems about the whole file (rowNumber null) or
// the header row are not rows; they fail the import before this step.
import type { Database, Json } from "@/types/database";

import { issueKindLabel } from "./issue-kind";
import type { ImportIssue, ImportTable } from "./types";

export type ImportRowInsert = Database["deg360"]["Tables"]["import_rows"]["Insert"];
export type ImportRowStatus = Database["deg360"]["Enums"]["import_row_status"];

/**
 * One status per row, because import_rows keeps one:
 * - an error wins: "unmatched" if every error in the row is a matching problem, else "invalid";
 * - a skipped row (warning, e.g. a duplicate) is "skipped";
 * - otherwise "valid" (info issues, such as an empty optional field, do not stop a row).
 */
export function rowStatus(issues: readonly ImportIssue[]): ImportRowStatus {
  const errors = issues.filter((issue) => issue.severity === "error");
  if (errors.length > 0) {
    return errors.every((issue) => issue.problem === "unmatched") ? "unmatched" : "invalid";
  }
  if (issues.some((issue) => issue.severity === "warning")) return "skipped";
  return "valid";
}

/** What is stored in import_rows.issues: what the screen and the CSV show, nothing else. */
export function toStoredIssue(issue: ImportIssue): Json {
  return {
    column: issue.column,
    message: issue.message,
    severity: issue.severity,
    kind: issueKindLabel(issue),
    ...(issue.problem ? { problem: issue.problem } : {}),
    ...(issue.missing ? { missing: issue.missing } : {}),
  };
}

export function toImportRowInserts(
  importId: string,
  table: ImportTable,
  issues: readonly ImportIssue[],
): ImportRowInsert[] {
  const issuesByRow = new Map<number, ImportIssue[]>();
  for (const issue of issues) {
    if (issue.rowNumber === null) continue;
    const rowIssues = issuesByRow.get(issue.rowNumber) ?? [];
    rowIssues.push(issue);
    issuesByRow.set(issue.rowNumber, rowIssues);
  }

  return table.rows.map((row) => {
    const rowIssues = issuesByRow.get(row.rowNumber) ?? [];
    return {
      import_id: importId,
      row_number: row.rowNumber,
      raw: row.cells,
      status: rowStatus(rowIssues),
      issues: rowIssues.map(toStoredIssue),
    };
  });
}
