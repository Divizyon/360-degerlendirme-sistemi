import { describe, expect, it } from "vitest";

import { gridToTable, normalizeHeader } from "./table";

const limits = { maxRows: 3 };

describe("normalizeHeader", () => {
  it("ignores case, line breaks and repeated spaces", () => {
    expect(normalizeHeader("  İletişim\n  becerin nasıl? ")).toBe("iletişim becerin nasıl?");
  });
});

describe("gridToTable", () => {
  it("uses Excel row numbers and skips empty rows", () => {
    const result = gridToTable(
      [
        ["Soru metni", "Soru türü"],
        ["Takıma yardım eder", "Ölçek"],
        [null, ""],
        ["  Geri bildirim verir  ", "Açık uçlu"],
      ],
      limits,
    );

    expect(result).toEqual({
      ok: true,
      table: {
        headers: ["Soru metni", "Soru türü"],
        rows: [
          { rowNumber: 2, cells: { "Soru metni": "Takıma yardım eder", "Soru türü": "Ölçek" } },
          { rowNumber: 4, cells: { "Soru metni": "Geri bildirim verir", "Soru türü": "Açık uçlu" } },
        ],
      },
    });
  });

  it("turns numbers and dates into text", () => {
    const result = gridToTable(
      [
        ["Puan", "Tarih"],
        [5, new Date("2026-12-05T00:00:00Z")],
      ],
      limits,
    );

    expect(result.ok && result.table.rows[0].cells).toEqual({ Puan: "5", Tarih: "2026-12-05" });
  });

  it("fills missing cells at the end of a row with empty text", () => {
    const result = gridToTable([["A", "B"], ["1"]], limits);

    expect(result.ok && result.table.rows[0].cells).toEqual({ A: "1", B: "" });
  });

  it("rejects a file without a header row", () => {
    const result = gridToTable([], limits);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues[0].message).toBe("Dosya boş ya da başlık satırı yok.");
  });

  it("rejects empty and repeated headers", () => {
    const result = gridToTable([["Soru metni", "", "soru metni "]], limits);

    expect(!result.ok && result.issues.map((issue) => issue.message)).toEqual([
      "2. sütunun başlığı boş.",
      '"soru metni" başlığı birden fazla kez kullanılmış.',
    ]);
  });

  it("rejects more data rows than the limit", () => {
    const result = gridToTable([["A"], ["1"], ["2"], ["3"], ["4"]], limits);

    expect(!result.ok && result.issues[0].message).toBe(
      "Dosyada en fazla 3 veri satırı olabilir.",
    );
  });

  it("accepts exactly the limit", () => {
    const result = gridToTable([["A"], ["1"], ["2"], ["3"], [""]], limits);

    expect(result.ok && result.table.rows).toHaveLength(3);
  });
});
