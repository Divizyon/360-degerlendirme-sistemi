import { describe, expect, it } from "vitest";
import { z } from "zod";

import type { ImportTable } from "./types";
import { validateRows } from "./validate-rows";

const columns = {
  body: { header: "Soru metni", required: true },
  score: { header: "Puan", required: true },
  note: { header: "Not", required: false },
};

const schema = z.object({
  body: z.string({ error: "Soru metni zorunludur." }),
  score: z.coerce
    .number({ error: "Puan bir sayı olmalıdır." })
    .int({ error: "Puan bir tam sayı olmalıdır." })
    .min(1, { error: "Puan 1 ile 5 arasında olmalıdır." })
    .max(5, { error: "Puan 1 ile 5 arasında olmalıdır." }),
  note: z.string().optional(),
});

function table(headers: string[], rows: string[][]): ImportTable {
  return {
    headers,
    rows: rows.map((values, index) => ({
      rowNumber: index + 2,
      cells: Object.fromEntries(headers.map((header, column) => [header, values[column]])),
    })),
  };
}

describe("validateRows", () => {
  it("returns valid rows with their row numbers", () => {
    const result = validateRows(table(["Soru metni", "Puan"], [["Takıma yardım eder", "4"]]), columns, schema);

    expect(result).toEqual({
      valid: [{ rowNumber: 2, data: { body: "Takıma yardım eder", score: 4 } }],
      issues: [],
    });
  });

  it("matches headers without case and spaces", () => {
    const result = validateRows(table([" SORU METNİ ", "puan"], [["A", "1"]]), columns, schema);

    expect(result.valid).toHaveLength(1);
  });

  it("lists each wrong cell with row number, column and reason", () => {
    const result = validateRows(
      table(["Soru metni", "Puan", "Not"], [
        ["A", "3", ""],
        ["", "7", ""],
        ["C", "x", ""],
      ]),
      columns,
      schema,
    );

    expect(result.valid.map((row) => row.rowNumber)).toEqual([2]);
    expect(result.issues).toEqual([
      { rowNumber: 3, column: "Soru metni", message: "Soru metni zorunludur.", severity: "error" },
      { rowNumber: 3, column: "Puan", message: "Puan 1 ile 5 arasında olmalıdır.", severity: "error" },
      { rowNumber: 4, column: "Puan", message: "Puan bir sayı olmalıdır.", severity: "error" },
    ]);
  });

  it("stops when a required column is missing", () => {
    const result = validateRows(table(["Soru metni"], [["A"]]), columns, schema);

    expect(result.valid).toEqual([]);
    expect(result.issues).toEqual([
      {
        rowNumber: 1,
        column: "Puan",
        message: '"Puan" sütunu dosyada yok. Şablondaki başlıkları değiştirmeyin.',
        severity: "error",
      },
    ]);
  });
});
