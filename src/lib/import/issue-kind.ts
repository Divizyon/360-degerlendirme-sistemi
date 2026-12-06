// The "Tür" text of an import issue, the same on screen and in the CSV (US 2.4.2).
import type { ImportIssue } from "./types";

/**
 * A missing required field wins over the row's status, so the user sees what
 * to fill in first. The row's status (problem) is per row: in a row that also
 * has a wrong value, an unmatched person is shown as "Geçersiz".
 */
export function issueKindLabel(issue: ImportIssue): string {
  switch (issue.severity) {
    case "warning":
      return "Atlandı";
    case "info":
      return issue.missing === "optional" ? "İsteğe bağlı alan boş" : "Bilgi";
    case "error":
      if (issue.missing === "required") return "Zorunlu alan eksik";
      if (issue.problem === "unmatched") return "Eşleşmedi";
      if (issue.problem === "invalid") return "Geçersiz";
      return "Hata";
  }
}
