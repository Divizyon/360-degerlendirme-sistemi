// US 2.1.1 AC5: aktarım sonunda başarılı ve hatalı satır sayısı.
import type { ImportIssue } from "@/lib/import/types";

import type { PlannedRow } from "./duplicates";

export type InventoryImportSummary = {
  /** Dosyadaki veri satırı sayısı (boş satırlar sayılmaz). */
  totalRows: number;
  /** Yeni kayıt olarak eklenecek satırlar. */
  created: number;
  /** Mevcut kaydı güncelleyecek satırlar. */
  updated: number;
  /** Uyarıyla atlanan satırlar (tekrar eden ya da "atla" seçilen). */
  skipped: number;
  /** En az bir hatası olan satırlar. */
  failed: number;
};

export function summarizeInventoryImport(
  totalRows: number,
  rows: PlannedRow[],
  errors: ImportIssue[],
  warnings: ImportIssue[],
): InventoryImportSummary {
  const rowsWith = (issues: ImportIssue[]) =>
    new Set(issues.flatMap((issue) => (issue.rowNumber === null ? [] : [issue.rowNumber]))).size;

  return {
    totalRows,
    created: rows.filter((row) => row.action === "create").length,
    updated: rows.filter((row) => row.action === "update").length,
    skipped: rowsWith(warnings),
    failed: rowsWith(errors),
  };
}
