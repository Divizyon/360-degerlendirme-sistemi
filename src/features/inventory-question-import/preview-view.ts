// What the preview screen shows. Plain data only, so it can go from the Server Action to the browser.
import { ANSWER_KIND_LABELS } from "@/features/inventory-questions/schemas";
import { type ImportIssueListData, toIssueListData } from "@/lib/import/issue-view";

import type { InventoryImportPreview } from "./process";

/** Long files are not drawn in full; the counts above the table stay exact. */
export const MAX_PREVIEW_ROWS = 200;

export type InventoryPreviewRow = {
  rowNumber: number;
  section: string;
  body: string;
  kind: string;
  /** "Her zaman (5)" for scored options, the label alone otherwise; empty for open-ended questions. */
  options: string[];
};

export type InventoryPreviewView = {
  totalRows: number;
  addCount: number;
  errorRowCount: number;
  skippedCount: number;
  rows: InventoryPreviewRow[];
  issues: ImportIssueListData;
};

export function toInventoryPreviewView(preview: InventoryImportPreview): InventoryPreviewView {
  if (!preview.ok) {
    return { totalRows: 0, addCount: 0, errorRowCount: 0, skippedCount: 0, rows: [], issues: toIssueListData(preview.errors) };
  }
  const errorRows = new Set(preview.errors.map((issue) => issue.rowNumber).filter((row) => row !== null));
  return {
    totalRows: preview.totalRows,
    addCount: preview.rows.length,
    errorRowCount: errorRows.size,
    skippedCount: preview.warnings.length,
    rows: preview.rows.slice(0, MAX_PREVIEW_ROWS).map(({ rowNumber, data }) => ({
      rowNumber,
      section: data.section,
      body: data.body,
      kind: ANSWER_KIND_LABELS[data.kind],
      options: data.options.map((option) => (data.kind === "single_scored" ? `${option.label} (${option.score})` : option.label)),
    })),
    issues: toIssueListData([...preview.errors, ...preview.warnings]),
  };
}
