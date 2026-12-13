import { describe, expect, it } from "vitest";

import { getNavItemsForRole } from "./nav-items";

describe("getNavItemsForRole", () => {
  it("returns program team navigation links", () => {
    const hrefs = getNavItemsForRole("program_ekibi").map((item) => item.href);
    expect(hrefs).toEqual([
      "/donemler",
      "/soru-havuzu",
      "/ilerleme",
      "/karsilastirma/gelisim",
      "/aktarim/akran",
      "/sonuclar/baslangic-envanteri",
      "/geri-bildirimlerim",
    ]);
  });

  it("returns participant and mentor evaluation and results links", () => {
    expect(getNavItemsForRole("katilimci").map((item) => item.href)).toEqual([
      "/degerlendirmelerim",
      "/sonuclarim",
    ]);
    expect(getNavItemsForRole("mentor").map((item) => item.href)).toEqual([
      "/degerlendirmelerim",
      "/sonuclarim",
      "/geri-bildirimlerim",
    ]);
  });

  it("returns an empty static list for direktor (ProgramLevelNavLink provides its link)", () => {
    expect(getNavItemsForRole("direktor")).toEqual([]);
  });
});
