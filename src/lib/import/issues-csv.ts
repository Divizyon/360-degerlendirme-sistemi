// Turns the issue list into a CSV the user can download (US 2.4.2 AC4).
import Papa from "papaparse";

import type { ImportIssue } from "./types";

const SEVERITY_LABELS: Record<ImportIssue["severity"], string> = {
  error: "Hata",
  warning: "Uyarı",
  info: "Bilgi",
};

/**
 * Uses ";" and a UTF-8 BOM so Excel in Turkish opens it in columns
 * with correct characters (ş, ğ, ı).
 */
export function issuesToCsv(issues: ImportIssue[]): string {
  const rows = issues.map((issue) => [
    issue.rowNumber === null ? "Dosya" : String(issue.rowNumber),
    protectFormula(issue.column ?? ""),
    SEVERITY_LABELS[issue.severity],
    protectFormula(issue.message),
  ]);

  const csv = Papa.unparse(
    { fields: ["Satır", "Sütun", "Tür", "Neden"], data: rows },
    { delimiter: ";" },
  );
  return `﻿${csv}`;
}

/**
 * Messages can contain text from the uploaded file. A cell starting with
 * = + - @ would run as a formula in Excel (CSV injection), so prefix it.
 */
function protectFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
