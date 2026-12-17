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
      "/sonuclar/ekipler",
      "/geri-bildirimlerim",
      "/akran-inceleme-yetkisi",
      "/akran-degerlendirme-kayitlari",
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
      "/ekip-sonuclarim",
      "/geri-bildirimlerim",
    ]);
  });

  it("gives direktor only the aggregate team results link (Program seviyesi comes from ProgramLevelNavLink)", () => {
    expect(getNavItemsForRole("direktor")).toEqual([{ href: "/sonuclar/ekipler", label: "Ekip sonuçları" }]);
  });
});
