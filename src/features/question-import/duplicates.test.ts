import { describe, expect, it } from "vitest";

import type { ValidRow } from "@/lib/import/validate-rows";

import { skipDuplicates } from "./duplicates";
import type { QuestionRow } from "./schemas";

function row(rowNumber: number, body: string, competencyId = "c1"): ValidRow<QuestionRow> {
  return {
    rowNumber,
    data: { body, competencyId, questionType: "scale", raterTypes: ["self"], options: [] },
  };
}

describe("skipDuplicates", () => {
  it("skips questions already in the period and repeats in the file", () => {
    const result = skipDuplicates(
      [
        row(2, "Takıma yardım eder."),
        row(3, "Geri bildirim verir"),
        row(4, "  geri  BİLDİRİM verir? "),
        row(5, "Geri bildirim verir", "c2"),
      ],
      [{ body: "Takıma yardım eder", competencyId: "c1" }],
    );

    expect(result.rows.map((kept) => kept.rowNumber)).toEqual([3, 5]);
    expect(result.warnings).toEqual([
      {
        rowNumber: 2,
        column: "Soru metni",
        message: "Bu soru aynı yetkinlikle dönemde zaten var; satır atlandı.",
        severity: "warning",
      },
      {
        rowNumber: 4,
        column: "Soru metni",
        message: "Bu soru aynı yetkinlikle 3. satırda da var; satır atlandı.",
        severity: "warning",
      },
    ]);
  });

  it("names the question bank when the questions go to the bank", () => {
    const result = skipDuplicates(
      [row(2, "Geri bildirim verir")],
      [{ body: "Geri bildirim verir", competencyId: "c1" }],
      "bank",
    );
    expect(result.warnings[0].message).toBe("Bu soru aynı yetkinlikle soru havuzunda zaten var; satır atlandı.");
  });
});
