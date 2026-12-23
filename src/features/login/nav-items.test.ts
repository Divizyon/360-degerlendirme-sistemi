import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/auth/roles";

import {
  findActiveNavHref,
  getMobileNavForRole,
  getMobilePageTitle,
  getNavGroupsForRole,
  getNavItemsForRole,
  getBreadcrumb,
  roleHasPendingBadge,
} from "./nav-items";

describe("getNavGroupsForRole", () => {
  it("organizes program team navigation into Genel bakış on top (no heading), the five prototype groups, without program-seviyesi", () => {
    const groups = getNavGroupsForRole("program_ekibi");

    expect(groups.map((group) => group.label)).toEqual([
      null,
      "Dönem",
      "İzleme",
      "Sonuçlar",
      "Benim",
      "Yönetim",
    ]);
    expect(groups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/genel-bakis"],
      ["/donemler", "/soru-havuzu"],
      ["/ilerleme"],
      ["/sonuclar/ekipler", "/karsilastirma/gelisim"],
      ["/geri-bildirimler"],
      ["/akran-inceleme-yetkisi"],
    ]);

    const flatHrefs = getNavItemsForRole("program_ekibi").map((item) => item.href);
    expect(flatHrefs).not.toContain("/program-seviyesi");
  });

  it("has no Sprintler or Katılımcılar item: people and sprints come from the shared tables", () => {
    for (const role of ROLES) {
      const hrefs = [
        ...getNavItemsForRole(role).map((item) => item.href),
        ...getMobileNavForRole(role).moreItems.map((item) => item.href),
      ];
      expect(hrefs).not.toContain("/sprintler");
      expect(hrefs).not.toContain("/katilimcilar");
    }
  });

  it("organizes participant and mentor groups per design-rules v4", () => {
    const participantGroups = getNavGroupsForRole("katilimci");
    expect(participantGroups.map((group) => group.label)).toEqual(["Benim"]);
    expect(participantGroups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/ozetim", "/degerlendirmelerim", "/sonuclarim", "/sonuclarim/karsilastir"],
    ]);

    const mentorGroups = getNavGroupsForRole("mentor");
    // "Genel bakış" on top in its own group without a heading, as for the program team.
    expect(mentorGroups.map((group) => group.label)).toEqual([null, "Değerlendirme", "Sonuçlar"]);
    expect(mentorGroups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/mentor-genel-bakis"],
      ["/degerlendirmelerim"],
      ["/sonuclarim", "/ekip-sonuclarim", "/envanter-gelisimi", "/geri-bildirimler"],
    ]);
  });

  it("gives direktor only the aggregate team results link, without program-seviyesi", () => {
    const groups = getNavGroupsForRole("direktor");
    expect(groups.map((group) => group.label)).toEqual(["Sonuçlar"]);
    expect(groups.map((group) => group.items.map((item) => ({ href: item.href, label: item.label })))).toEqual([
      [{ href: "/sonuclar/ekipler", label: "Sprint Sonuçları" }],
    ]);
  });

  it("has no Bildirimler item in any menu: the top-bar bell opens it (Efe, 23 Ara)", () => {
    for (const role of ROLES) {
      const mobile = getMobileNavForRole(role);
      const hrefs = [...getNavItemsForRole(role), ...mobile.tabs, ...mobile.moreItems].map((item) => item.href);
      expect(hrefs).not.toContain("/bildirimler");
      expect(getNavGroupsForRole(role).every((group) => group.items.length > 0)).toBe(true);
      // The page itself stays, with its title.
      expect(getMobilePageTitle("/bildirimler", getNavItemsForRole(role))).toBe("Bildirimler");
      expect(getBreadcrumb("/bildirimler", getNavGroupsForRole(role))?.page).toBe("Bildirimler");
    }
  });

  it("attaches a lucide icon component to every nav item for every role", () => {
    for (const role of ROLES) {
      const items = getNavItemsForRole(role);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.icon).toBeDefined();
      }
    }
  });
});

describe("getMobileNavForRole", () => {
  it("keeps total mobile bottom tabs at or below 5 for every role", () => {
    for (const role of ROLES) {
      const mobile = getMobileNavForRole(role);
      const totalButtons = mobile.tabs.length + (mobile.moreItems.length > 0 ? 1 : 0);
      expect(totalButtons).toBeLessThanOrEqual(5);
    }
  });

  it("gives program team 3 primary tabs plus the rest under Diğer, without Aktarım", () => {
    const mobile = getMobileNavForRole("program_ekibi");
    expect(mobile.tabs.map((item) => item.href)).toEqual([
      "/donemler",
      "/ilerleme",
      "/sonuclar/ekipler",
    ]);
    expect(mobile.moreItems.map((item) => item.href)).toEqual([
      "/genel-bakis",
      "/soru-havuzu",
      "/karsilastirma/gelisim",
      "/geri-bildirimler",
      "/akran-inceleme-yetkisi",
    ]);
  });

  it("omits bottom tabs for direktor", () => {
    const mobile = getMobileNavForRole("direktor");
    expect(mobile.tabs).toEqual([]);
    expect(mobile.moreItems).toEqual([]);
  });

  it("defines non-empty mobileLabel only for myEvaluations, myResults, and myFeedbacks", () => {
    const uniqueItems = new Map(
      ROLES.flatMap((role) => getNavItemsForRole(role)).map((item) => [item.href, item]),
    );
    const expected = new Map<string, string>([
      ["/degerlendirmelerim", "Görevler"],
      ["/sonuclarim", "Sonuçlar"],
      ["/geri-bildirimler", "Geri bildirim"],
    ]);

    for (const [href, item] of uniqueItems) {
      const expectedLabel = expected.get(href);
      if (expectedLabel !== undefined) {
        expect(item.mobileLabel).toBe(expectedLabel);
        expect(item.mobileLabel?.trim().length).toBeGreaterThan(0);
      } else {
        expect(item.mobileLabel).toBeUndefined();
      }
    }
  });
});

describe("roleHasPendingBadge", () => {
  it("enables pending badge only for roles with Değerlendirmelerim", () => {
    expect(roleHasPendingBadge("katilimci")).toBe(true);
    expect(roleHasPendingBadge("mentor")).toBe(true);
    expect(roleHasPendingBadge("program_ekibi")).toBe(false);
    expect(roleHasPendingBadge("direktor")).toBe(false);
  });
});

describe("findActiveNavHref", () => {
  const programItems = getNavItemsForRole("program_ekibi");
  const participantItems = getNavItemsForRole("katilimci");

  it("matches exact paths and nested subpaths", () => {
    expect(findActiveNavHref("/donemler", programItems)).toBe("/donemler");
    expect(findActiveNavHref("/donemler/123", programItems)).toBe("/donemler");
    expect(findActiveNavHref("/donemler/123/seviyeler", programItems)).toBe("/donemler");
    expect(findActiveNavHref("/soru-havuzu/q-1/duzenle", programItems)).toBe("/soru-havuzu");
    expect(findActiveNavHref("/degerlendirmeler/abc", participantItems)).toBe(
      "/degerlendirmelerim",
    );
    expect(findActiveNavHref("/degerlendirmeler/abc", programItems)).toBe("/geri-bildirimler");
    expect(findActiveNavHref("/degerlendirmeler/abc", getNavItemsForRole("mentor"))).toBe(
      "/degerlendirmelerim",
    );
    expect(findActiveNavHref("/sonuclarim/gelisim", participantItems)).toBe("/sonuclarim");
    expect(findActiveNavHref("/sonuclarim/karsilastir", participantItems)).toBe(
      "/sonuclarim/karsilastir",
    );
  });

  it("matches grouped section prefixes for comparisons; import pages have no menu item", () => {
    expect(findActiveNavHref("/aktarim/baslangic-envanteri", programItems)).toBeNull();
    expect(findActiveNavHref("/aktarim/imp-1", programItems)).toBeNull();
    expect(findActiveNavHref("/karsilastirma/akran", programItems)).toBe(
      "/karsilastirma/gelisim",
    );
  });

  it("handles trailing slashes and isolates sibling paths", () => {
    expect(findActiveNavHref("/donemler/", programItems)).toBe("/donemler");
    expect(findActiveNavHref("/sonuclar/ekipler", programItems)).toBe("/sonuclar/ekipler");
    // Eski envanter sonuçları adresi menüde yok (Sonuçlar sayfasına yönlenir).
    expect(findActiveNavHref("/sonuclar/baslangic-envanteri", programItems)).toBeNull();
    expect(findActiveNavHref("/sonuclarim", participantItems)).toBe("/sonuclarim");
    expect(findActiveNavHref("/sonuclar/ekipler", participantItems)).toBeNull();
    expect(findActiveNavHref("/bilinmeyen-sayfa", programItems)).toBeNull();
  });

  it("resolves mobile page title from matched item, standalone pages, or falls back", () => {
    expect(getMobilePageTitle("/sonuclar/ekipler", programItems)).toBe("Sprint Sonuçları");
    expect(getMobilePageTitle("/donemler/123", programItems)).toBe("Dönemler");
    expect(getMobilePageTitle("/profilim", programItems)).toBe("Profilim");
    expect(getMobilePageTitle("/bilinmeyen", programItems)).toBe("360° Değerlendirme");
  });
});

describe("getBreadcrumb", () => {
  it("returns the menu group and item of the current page, also for sub-pages", () => {
    const groups = getNavGroupsForRole("program_ekibi");
    expect(getBreadcrumb("/donemler", groups)).toEqual({ group: "Dönem", page: "Dönemler" });
    expect(getBreadcrumb("/donemler/abc/atamalar", groups)).toEqual({ group: "Dönem", page: "Dönemler" });
    expect(getBreadcrumb("/aktarim/bitis-envanteri", groups)).toEqual({ group: null, page: "Aktarım" });
    // Yetkinlikler moved into the Soru havuzu dialog.
    expect(getBreadcrumb("/yetkinlikler/abc/duzenle", groups)).toBeNull();
    // Efe rev35: a team's detail page sits under "Genel bakış".
    expect(getBreadcrumb("/genel-bakis/7", groups)?.page).toBe(getBreadcrumb("/genel-bakis", groups)?.page);
    expect(getBreadcrumb("/genel-bakis/7", groups)?.page).toBe("Genel Bakış");
    expect(getBreadcrumb("/akran-inceleme-yetkisi", groups)).toEqual({
      group: "Yönetim",
      page: "Hesap Yetkisi",
    });
    // The peer-review records page was removed (Efe, 21 Ara).
    expect(getBreadcrumb("/akran-degerlendirme-kayitlari", groups)).toBeNull();
  });

  it("resolves standalone pages like /profilim and returns null when unknown", () => {
    const groups = getNavGroupsForRole("katilimci");
    expect(getBreadcrumb("/profilim", groups)).toEqual({ group: "Hesap", page: "Profilim" });
    expect(getBreadcrumb("/bilinmeyen", groups)).toBeNull();
  });
});

describe("Yetkinlikler and Aktarım removed from the menu", () => {
  it("does not show Yetkinlikler in the navigation menu for any role", () => {
    for (const role of ROLES) {
      const hrefs = [
        ...getNavItemsForRole(role).map((item) => item.href),
        ...getMobileNavForRole(role).moreItems.map((item) => item.href),
      ];
      expect(hrefs).not.toContain("/yetkinlikler");
    }
  });

  // Efe (22 Ara): Aktarım opens from the Sonuçlar button; its pages keep the "Aktarım" title.
  it("shows Aktarım in no role's desktop or mobile menu, but keeps its title and breadcrumb", () => {
    for (const role of ROLES) {
      const mobile = getMobileNavForRole(role);
      const hrefs = [
        ...getNavItemsForRole(role).map((item) => item.href),
        ...mobile.tabs.map((item) => item.href),
        ...mobile.moreItems.map((item) => item.href),
      ];
      expect(hrefs.some((href) => href.startsWith("/aktarim"))).toBe(false);
    }
    expect(getMobilePageTitle("/aktarim/akran", getNavItemsForRole("program_ekibi"))).toBe("Aktarım");
    expect(getBreadcrumb("/aktarim/akran", getNavGroupsForRole("program_ekibi"))).toEqual({ group: null, page: "Aktarım" });
  });
});

describe("Gelişim karşılaştırması (Efe, 21 Ara)", () => {
  it("names the /karsilastirma item Gelişim karşılaştırması on desktop, mobile and in the breadcrumb", () => {
    const desktop = getNavItemsForRole("program_ekibi").find((item) => item.href === "/karsilastirma/gelisim");
    const mobile = getMobileNavForRole("program_ekibi").moreItems.find((item) => item.href === "/karsilastirma/gelisim");
    expect(desktop?.label).toBe("Gelişim Karşılaştırması");
    expect(mobile?.mobileLabel ?? mobile?.label).toBe("Gelişim Karşılaştırması");
    expect(getBreadcrumb("/karsilastirma/akran", getNavGroupsForRole("program_ekibi"))?.page).toBe("Gelişim Karşılaştırması");
  });
});
