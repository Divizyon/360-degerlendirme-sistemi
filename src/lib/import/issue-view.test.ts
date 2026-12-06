import { describe, expect, it } from "vitest";

import { issueKindLabel } from "./issue-kind";
import { sortIssues, summarizeIssues, toIssueListData } from "./issue-view";
import type { ImportIssue } from "./types";

function issue(overrides: Partial<ImportIssue>): ImportIssue {
  return { rowNumber: 2, column: "Puan", message: "Sorun.", severity: "error", ...overrides };
}

describe("issueKindLabel", () => {
  it.each<[Partial<ImportIssue>, string]>([
    [{ severity: "error", problem: "invalid", missing: "required" }, "Zorunlu alan eksik"],
    [{ severity: "error", problem: "unmatched" }, "Eşleşmedi"],
    [{ severity: "error", problem: "invalid" }, "Geçersiz"],
    [{ severity: "error" }, "Hata"],
    [{ severity: "warning" }, "Atlandı"],
    [{ severity: "info", missing: "optional" }, "İsteğe bağlı alan boş"],
    [{ severity: "info" }, "Bilgi"],
  ])("labels %o as %s", (overrides, label) => {
    expect(issueKindLabel(issue(overrides))).toBe(label);
  });
});

describe("sortIssues", () => {
  it("puts file issues first and keeps the order inside a row", () => {
    const sorted = sortIssues([
      issue({ rowNumber: 5, message: "b" }),
      issue({ rowNumber: 3, message: "a1" }),
      issue({ rowNumber: null, message: "dosya" }),
      issue({ rowNumber: 3, message: "a2" }),
    ]);

    expect(sorted.map((i) => i.message)).toEqual(["dosya", "a1", "a2", "b"]);
  });
});

describe("summarizeIssues", () => {
  it("counts required and optional gaps separately (AC2) and failed rows once", () => {
    const summary = summarizeIssues([
      issue({ rowNumber: 2, problem: "invalid", missing: "required" }),
      issue({ rowNumber: 2, problem: "invalid" }),
      issue({ rowNumber: 3, problem: "unmatched" }),
      issue({ rowNumber: 4, severity: "info", missing: "optional" }),
      issue({ rowNumber: 5, severity: "info", missing: "optional" }),
      issue({ rowNumber: 6, severity: "warning" }),
      issue({ rowNumber: null }),
    ]);

    expect(summary).toEqual({
      failedRows: 2,
      unmatchedRows: 1,
      invalidRows: 1,
      missingRequired: 1,
      missingOptional: 2,
      skippedRows: 1,
    });
  });
});

describe("toIssueListData", () => {
  it("returns nothing to download when there are no issues", () => {
    expect(toIssueListData([])).toEqual({
      summary: {
        failedRows: 0,
        unmatchedRows: 0,
        invalidRows: 0,
        missingRequired: 0,
        missingOptional: 0,
        skippedRows: 0,
      },
      rows: [],
      totalCount: 0,
      csv: null,
    });
  });

  it("limits the screen list but keeps every issue in the CSV", () => {
    const issues = [4, 2, 3].map((rowNumber) => issue({ rowNumber, problem: "invalid" }));

    const data = toIssueListData(issues, 2);

    expect(data.totalCount).toBe(3);
    expect(data.rows).toEqual([
      { rowNumber: 2, column: "Puan", kind: "Geçersiz", severity: "error", message: "Sorun." },
      { rowNumber: 3, column: "Puan", kind: "Geçersiz", severity: "error", message: "Sorun." },
    ]);
    expect(data.csv?.slice(1).split("\r\n")).toHaveLength(4);
  });
});
