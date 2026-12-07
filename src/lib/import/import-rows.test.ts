import { describe, expect, it } from "vitest";

import { rowStatus, toImportRowInserts } from "./import-rows";
import type { ImportIssue, ImportTable } from "./types";

const table: ImportTable = {
  headers: ["E-posta", "Yetkinlik", "Puan"],
  rows: [
    { rowNumber: 2, cells: { "E-posta": "ayse@example.com", Yetkinlik: "İletişim", Puan: "4" } },
    { rowNumber: 3, cells: { "E-posta": "yok@example.com", Yetkinlik: "İletişim", Puan: "4" } },
    { rowNumber: 4, cells: { "E-posta": "mehmet@example.com", Yetkinlik: "İletişim", Puan: "9" } },
  ],
};

const issue = (overrides: Partial<ImportIssue>): ImportIssue => ({
  rowNumber: 2,
  column: null,
  message: "Sorun",
  severity: "error",
  ...overrides,
});

describe("rowStatus", () => {
  it("is valid with no issues or only info issues", () => {
    expect(rowStatus([])).toBe("valid");
    expect(rowStatus([issue({ severity: "info", missing: "optional" })])).toBe("valid");
  });

  it("is unmatched when every error is a matching problem (fixable by hand, US 2.4.4)", () => {
    expect(rowStatus([issue({ problem: "unmatched" }), issue({ problem: "unmatched" })])).toBe("unmatched");
  });

  it("is invalid when any error has to be fixed in the file", () => {
    expect(rowStatus([issue({ problem: "unmatched" }), issue({ problem: "invalid" })])).toBe("invalid");
    expect(rowStatus([issue({})])).toBe("invalid");
  });

  it("is skipped for a warning, e.g. a duplicate row", () => {
    expect(rowStatus([issue({ severity: "warning" })])).toBe("skipped");
  });

  it("lets an error win over a warning", () => {
    expect(rowStatus([issue({ severity: "warning" }), issue({ problem: "invalid" })])).toBe("invalid");
  });
});

describe("toImportRowInserts", () => {
  const issues: ImportIssue[] = [
    { rowNumber: 3, column: "E-posta", message: "Kişi bulunamadı.", severity: "error", problem: "unmatched" },
    { rowNumber: 4, column: "Puan", message: "Puan 1–5 arasında olmalı.", severity: "error", problem: "invalid" },
    { rowNumber: null, column: null, message: "Dosya düzeyi uyarı", severity: "warning" },
  ];

  it("keeps every data row with its raw cells, status and issues", () => {
    const rows = toImportRowInserts("imp1", table, issues);

    expect(rows.map((r) => [r.row_number, r.status])).toEqual([
      [2, "valid"],
      [3, "unmatched"],
      [4, "invalid"],
    ]);
    expect(rows[0]).toEqual({
      import_id: "imp1",
      row_number: 2,
      raw: table.rows[0].cells,
      status: "valid",
      issues: [],
    });
  });

  it("stores the issue with the same kind label as the screen and the CSV", () => {
    const [, unmatched] = toImportRowInserts("imp1", table, issues);

    expect(unmatched.issues).toEqual([
      {
        column: "E-posta",
        message: "Kişi bulunamadı.",
        severity: "error",
        kind: "Eşleşmedi",
        problem: "unmatched",
      },
    ]);
  });

  it("does not turn file-level issues into rows", () => {
    expect(toImportRowInserts("imp1", table, issues)).toHaveLength(3);
  });
});
