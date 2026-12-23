import { describe, expect, it } from "vitest";

import { compactPeriodLabels } from "./period-axis-labels";

describe("compactPeriodLabels", () => {
  it("shortens sprint titles to one line and drops the program name (Efe 23 Ara)", () => {
    expect(
      compactPeriodLabels([
        "360° Değerlendirme · Bahar Sprint 1 sonu değerlendirmesi",
        "360° Değerlendirme · Sprint 1 ara değerlendirme · 2. değerlendirme",
        "360° Değerlendirme · Sprint 1 sonu değerlendirmesi · 3. değerlendirme",
        "360° Değerlendirme · Sprint 2 ara değerlendirme · 1. değerlendirme",
        "360° Değerlendirme · Sprint 2 ek değerlendirme · 2. değerlendirme",
        "360° Değerlendirme · Sprint 3 ara değerlendirme",
      ]),
    ).toEqual(["Bahar S1 sonu", "S1 ara", "S1 sonu", "S2 ara", "S2 ek", "S3 ara"]);
  });

  it("keeps the round only when two labels would be the same", () => {
    expect(compactPeriodLabels(["Sprint 2 ara · 1. değerlendirme", "Sprint 2 ara · 2. değerlendirme"])).toEqual([
      "S2 ara (1)",
      "S2 ara (2)",
    ]);
  });

  it("leaves other names readable", () => {
    expect(compactPeriodLabels(["SPR-04", "Güz dönemi"])).toEqual(["SPR-04", "Güz dönemi"]);
  });
});
