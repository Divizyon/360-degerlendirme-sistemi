import { describe, expect, it } from "vitest";

import { splitPeriodTitle } from "./my-period-results-view";

describe("splitPeriodTitle", () => {
  it("keeps the sprint as the heading and the programme apart (Efe 23 Ara)", () => {
    expect(splitPeriodTitle("360° Değerlendirme · Sprint 3 ara değerlendirme")).toEqual({
      program: "360° Değerlendirme",
      sprint: "Sprint 3 ara değerlendirme",
    });
    expect(splitPeriodTitle("Divizyon · Bahar · Sprint 1 sonu")).toEqual({ program: "Divizyon", sprint: "Bahar · Sprint 1 sonu" });
  });

  it("leaves a title without a programme as it is", () => {
    expect(splitPeriodTitle("SPR-01 – Günlük")).toEqual({ program: null, sprint: "SPR-01 – Günlük" });
  });
});
