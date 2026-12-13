// How import issues are shown on screen and in the CSV (US 2.4.2, T2.4.2-2).
// Every import screen uses the same labels, order and summary so the user
// sees the same information everywhere.
import { issueKindLabel } from "./issue-kind";
import { issuesToCsv } from "./issues-csv";
import type { ImportIssue } from "./types";

/** At most this many issues are listed on screen; the CSV has all of them. */
export const MAX_ISSUES_ON_SCREEN = 100;

/** File-level issues first, then by row number; issues of one row keep their order. */
export function sortIssues(issues: readonly ImportIssue[]): ImportIssue[] {
  return [...issues].sort((a, b) => (a.rowNumber ?? 0) - (b.rowNumber ?? 0));
}

export type ImportIssueSummary = {
  /** Rows that are not imported because of an error. */
  failedRows: number;
  /** Failed rows that can be fixed by matching a person or competency by hand (US 2.4.4). */
  unmatchedRows: number;
  /** Failed rows that have to be fixed in the file. */
  invalidRows: number;
  /** Empty required cells (AC2). */
  missingRequired: number;
  /** Empty optional cells; these rows are still imported (AC2). */
  missingOptional: number;
  /** Rows skipped with a note, e.g. duplicates. */
  skippedRows: number;
};

export function summarizeIssues(issues: readonly ImportIssue[]): ImportIssueSummary {
  const rowsWhere = (match: (issue: ImportIssue) => boolean) =>
    new Set(issues.filter((issue) => issue.rowNumber !== null && match(issue)).map((issue) => issue.rowNumber))
      .size;

  return {
    failedRows: rowsWhere((issue) => issue.severity === "error"),
    unmatchedRows: rowsWhere((issue) => issue.severity === "error" && issue.problem === "unmatched"),
    invalidRows: rowsWhere((issue) => issue.severity === "error" && issue.problem === "invalid"),
    missingRequired: issues.filter((issue) => issue.missing === "required").length,
    missingOptional: issues.filter((issue) => issue.missing === "optional").length,
    skippedRows: rowsWhere((issue) => issue.severity === "warning"),
  };
}

/** One issue as the screen shows it. Plain data, so it can go from a Server Action to the browser. */
export type ImportIssueRow = {
  rowNumber: number | null;
  column: string | null;
  kind: string;
  severity: ImportIssue["severity"];
  message: string;
};

export type ImportIssueListData = {
  summary: ImportIssueSummary;
  /** The first MAX_ISSUES_ON_SCREEN issues, sorted. */
  rows: ImportIssueRow[];
  totalCount: number;
  /** The full list as CSV; null when there is nothing to download. */
  csv: string | null;
};

/** Prepares the issue list on the server: the CSV is built here, not in the browser. */
export function toIssueListData(
  issues: readonly ImportIssue[],
  maxOnScreen = MAX_ISSUES_ON_SCREEN,
): ImportIssueListData {
  const sorted = sortIssues(issues);
  return {
    summary: summarizeIssues(sorted),
    rows: sorted.slice(0, maxOnScreen).map((issue) => ({
      rowNumber: issue.rowNumber,
      column: issue.column,
      kind: issueKindLabel(issue),
      severity: issue.severity,
      message: issue.message,
    })),
    totalCount: sorted.length,
    csv: sorted.length === 0 ? null : issuesToCsv(sorted),
  };
}
