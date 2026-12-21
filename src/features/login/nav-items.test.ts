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
  it("organizes program team navigation into Genel bakış on top (no heading), the five prototype groups and bottom Hesap (Bildirimler) without program-seviyesi", () => {
    const groups = getNavGroupsForRole("program_ekibi");

    expect(groups.map((group) => group.label)).toEqual([
      null,
      "Dönem",
      "İzleme",
      "Sonuçlar",
      "Benim",
      "Yönetim",
      null,
      "Hesap",
    ]);
    expect(groups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/genel-bakis"],
      ["/donemler", "/soru-havuzu"],
      ["/ilerleme"],
      ["/sonuclar/ekipler", "/katilimcilar", "/sonuclar/baslangic-envanteri", "/karsilastirma/gelisim"],
      ["/geri-bildirimlerim"],
      ["/akran-inceleme-yetkisi"],
      ["/aktarim/akran"],
      ["/bildirimler"],
    ]);

    const flatHrefs = getNavItemsForRole("program_ekibi").map((item) => item.href);
    expect(flatHrefs).not.toContain("/program-seviyesi");
  });

  it("has no Sprintler item, and shows Katılımcılar only to program_ekibi and direktor", () => {
    for (const role of ROLES) {
      const hrefs = [
        ...getNavItemsForRole(role).map((item) => item.href),
        ...getMobileNavForRole(role).moreItems.map((item) => item.href),
      ];
      expect(hrefs).not.toContain("/sprintler");
      if (role === "program_ekibi" || role === "direktor") {
        expect(hrefs).toContain("/katilimcilar");
      } else {
        expect(hrefs).not.toContain("/katilimcilar");
      }
    }
  });

  it("organizes participant and mentor groups per design-rules v4 with Bildirimler at the bottom", () => {
    const participantGroups = getNavGroupsForRole("katilimci");
    expect(participantGroups.map((group) => group.label)).toEqual(["Benim", "Hesap"]);
    expect(participantGroups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/degerlendirmelerim", "/sonuclarim", "/sonuclarim/karsilastir"],
      ["/bildirimler"],
    ]);

    const mentorGroups = getNavGroupsForRole("mentor");
    expect(mentorGroups.map((group) => group.label)).toEqual(["Değerlendirme", "Sonuçlar", "Hesap"]);
    expect(mentorGroups.map((group) => group.items.map((item) => item.href))).toEqual([
      ["/degerlendirmelerim"],
      ["/sonuclarim", "/ekip-sonuclarim", "/envanter-gelisimi", "/geri-bildirimlerim"],
      ["/bildirimler"],
    ]);
  });

  it("gives direktor team results and Katılımcılar plus bottom Bildirimler, without program-seviyesi", () => {
    const groups = getNavGroupsForRole("direktor");
    expect(groups.map((group) => group.label)).toEqual(["Sonuçlar", "Hesap"]);
    expect(groups.map((group) => group.items.map((item) => ({ href: item.href, label: item.label })))).toEqual([
      [
        { href: "/sonuclar/ekipler", label: "Ekip sonuçları" },
        { href: "/katilimcilar", label: "Katılımcılar" },
      ],
      [{ href: "/bildirimler", label: "Bildirimler" }],
    ]);
  });

  it("includes Bildirimler with unread badge at the bottom of the sidebar for all 4 roles", () => {
    for (const role of ROLES) {
      const groups = getNavGroupsForRole(role);
      const lastGroup = groups[groups.length - 1];
      const notificationsItem = lastGroup.items.find((item) => item.href === "/bildirimler");
      expect(notificationsItem).toBeDefined();
      expect(notificationsItem?.label).toBe("Bildirimler");
      expect(notificationsItem?.showUnreadBadge).toBe(true);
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

  it("gives program team 3 primary tabs plus 9 items under Diğer, Aktarım last", () => {
    const mobile = getMobileNavForRole("program_ekibi");
    expect(mobile.tabs.map((item) => item.href)).toEqual([
      "/donemler",
      "/ilerleme",
      "/sonuclar/ekipler",
    ]);
    expect(mobile.moreItems.map((item) => item.href)).toEqual([
      "/genel-bakis",
      "/soru-havuzu",
      "/katilimcilar",
      "/sonuclar/baslangic-envanteri",
      "/karsilastirma/gelisim",
      "/geri-bildirimlerim",
      "/akran-inceleme-yetkisi",
      "/aktarim/akran",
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
      ["/geri-bildirimlerim", "Geri bildirim"],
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
    expect(findActiveNavHref("/katilimcilar", programItems)).toBe("/katilimcilar");
    expect(findActiveNavHref("/katilimcilar/abc-123", programItems)).toBe("/katilimcilar");
    expect(findActiveNavHref("/katilimcilar/abc-123", getNavItemsForRole("direktor"))).toBe("/katilimcilar");
    expect(findActiveNavHref("/degerlendirmeler/abc", participantItems)).toBe(
      "/degerlendirmelerim",
    );
    expect(findActiveNavHref("/sonuclarim/gelisim", participantItems)).toBe("/sonuclarim");
    expect(findActiveNavHref("/sonuclarim/karsilastir", participantItems)).toBe(
      "/sonuclarim/karsilastir",
    );
  });

  it("matches grouped section prefixes for imports and comparisons", () => {
    expect(findActiveNavHref("/aktarim/baslangic-envanteri", programItems)).toBe(
      "/aktarim/akran",
    );
    expect(findActiveNavHref("/aktarim/imp-1", programItems)).toBe("/aktarim/akran");
    expect(findActiveNavHref("/karsilastirma/akran", programItems)).toBe(
      "/karsilastirma/gelisim",
    );
  });

  it("handles trailing slashes and isolates sibling paths", () => {
    expect(findActiveNavHref("/donemler/", programItems)).toBe("/donemler");
    expect(findActiveNavHref("/sonuclar/ekipler", programItems)).toBe("/sonuclar/ekipler");
    expect(findActiveNavHref("/sonuclar/baslangic-envanteri", programItems)).toBe(
      "/sonuclar/baslangic-envanteri",
    );
    expect(findActiveNavHref("/sonuclarim", participantItems)).toBe("/sonuclarim");
    expect(findActiveNavHref("/sonuclar/ekipler", participantItems)).toBeNull();
    expect(findActiveNavHref("/bilinmeyen-sayfa", programItems)).toBeNull();
  });

  it("resolves mobile page title from matched item, standalone pages, or falls back", () => {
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
    expect(getBreadcrumb("/genel-bakis/7", groups)?.page).toBe("Genel bakış");
    expect(getBreadcrumb("/akran-inceleme-yetkisi", groups)).toEqual({
      group: "Yönetim",
      page: "Akran inceleme yetkisi",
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

describe("Yetkinlikler removed from menu and Aktarım last in program team menu", () => {
  it("does not show Yetkinlikler in the navigation menu for any role", () => {
    for (const role of ROLES) {
      const hrefs = [
        ...getNavItemsForRole(role).map((item) => item.href),
        ...getMobileNavForRole(role).moreItems.map((item) => item.href),
      ];
      expect(hrefs).not.toContain("/yetkinlikler");
    }
  });

  it("puts Aktarım last: the last menu item above Hesap and the last item under Diğer", () => {
    const items = getNavGroupsForRole("program_ekibi")
      .filter((group) => group.id !== "account")
      .flatMap((group) => group.items.map((item) => item.href));
    expect(items.at(-1)).toBe("/aktarim/akran");
    expect(getMobileNavForRole("program_ekibi").moreItems.at(-1)?.href).toBe("/aktarim/akran");
    for (const role of ROLES) {
      const hrefs = getNavItemsForRole(role).map((item) => item.href);
      if (hrefs.includes("/aktarim/akran")) expect(hrefs.at(-2)).toBe("/aktarim/akran");
    }
  });
});

describe("Gelişim karşılaştırması (Efe, 21 Ara)", () => {
  it("names the /karsilastirma item Gelişim karşılaştırması on desktop, mobile and in the breadcrumb", () => {
    const desktop = getNavItemsForRole("program_ekibi").find((item) => item.href === "/karsilastirma/gelisim");
    const mobile = getMobileNavForRole("program_ekibi").moreItems.find((item) => item.href === "/karsilastirma/gelisim");
    expect(desktop?.label).toBe("Gelişim karşılaştırması");
    expect(mobile?.mobileLabel ?? mobile?.label).toBe("Gelişim karşılaştırması");
    expect(getBreadcrumb("/karsilastirma/akran", getNavGroupsForRole("program_ekibi"))?.page).toBe("Gelişim karşılaştırması");
  });
});
