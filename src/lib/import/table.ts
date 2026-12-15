// Turns a raw grid (rows of cells, header first) into an ImportTable.
// Pure function: shared by the CSV and XLSX readers and easy to test.
import type { ImportIssue, ImportLimits, ImportRow, ReadImportResult } from "./types";

export type RawCell = string | number | boolean | Date | null | undefined;

export function fileIssue(message: string): ImportIssue {
  return { rowNumber: null, column: null, message, severity: "error" };
}

export function cellToString(cell: RawCell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell).trim();
}

/**
 * Header labels are compared without case and surrounding spaces. Line breaks and
 * repeated spaces count as one space: question texts are used as headers.
 */
export function normalizeHeader(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

export function gridToTable(
  grid: RawCell[][],
  limits: Pick<ImportLimits, "maxRows">,
): ReadImportResult {
  const headerRow = (grid[0] ?? []).map(cellToString);
  const headers = trimTrailingEmpty(headerRow);

  if (headers.length === 0) {
    return { ok: false, issues: [fileIssue("Dosya boş ya da başlık satırı yok.")] };
  }

  const issues: ImportIssue[] = [];
  const seen = new Set<string>();
  headers.forEach((header, index) => {
    if (header === "") {
      issues.push({
        rowNumber: 1,
        column: null,
        message: `${index + 1}. sütunun başlığı boş.`,
        severity: "error",
      });
      return;
    }
    const key = normalizeHeader(header);
    if (seen.has(key)) {
      issues.push({
        rowNumber: 1,
        column: header,
        message: `"${header}" başlığı birden fazla kez kullanılmış.`,
        severity: "error",
      });
    }
    seen.add(key);
  });
  if (issues.length > 0) return { ok: false, issues };

  const rows: ImportRow[] = [];
  for (let index = 1; index < grid.length; index++) {
    const values = (grid[index] ?? []).map(cellToString);
    if (values.every((value) => value === "")) continue;

    if (rows.length === limits.maxRows) {
      return {
        ok: false,
        issues: [fileIssue(`Dosyada en fazla ${limits.maxRows} veri satırı olabilir.`)],
      };
    }

    const cells: Record<string, string> = {};
    headers.forEach((header, column) => {
      cells[header] = values[column] ?? "";
    });
    rows.push({ rowNumber: index + 1, cells });
  }

  return { ok: true, table: { headers, rows } };
}

function trimTrailingEmpty(values: string[]): string[] {
  let end = values.length;
  while (end > 0 && values[end - 1] === "") end--;
  return values.slice(0, end);
}
