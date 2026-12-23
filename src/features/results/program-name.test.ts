import { describe, expect, it } from "vitest";

import { sprintChoiceLabel } from "./program-name";

describe("sprintChoiceLabel", () => {
  it("drops the program name from period and notification titles, keeps the rest", () => {
    expect(sprintChoiceLabel("360° Değerlendirme · Sprint 3 ara değerlendirme sonuçların yayımlandı")).toBe(
      "Sprint 3 ara değerlendirme sonuçların yayımlandı",
    );
    expect(sprintChoiceLabel("Sprint 3 · 360 Değerlendirme")).toBe("Sprint 3");
    expect(sprintChoiceLabel("360° Değerlendirme")).toBe("360° Değerlendirme");
    expect(sprintChoiceLabel("Yeni bildirim")).toBe("Yeni bildirim");
  });
});
