import { describe, expect, it } from "vitest";

import { LEVEL_PAGES, levelPageHref, OTHER_SCOPE, parseIterationParam } from "./level-pages";

describe("level pages", () => {
  it("iki sayfanın adı ve yolu ayrıdır, biri diğerine geçer", () => {
    expect(LEVEL_PAGES.program).toEqual({ title: "Program seviyesi belirleme", href: "/program-seviyesi" });
    expect(LEVEL_PAGES.person).toEqual({ title: "Kişi seviyesi belirleme", href: "/program-seviyesi/kisi" });
    expect(OTHER_SCOPE.program).toBe("person");
    expect(OTHER_SCOPE.person).toBe("program");
  });

  it("geçiş bağlantısı seçili iterasyonu korur", () => {
    expect(levelPageHref("person", 97)).toBe("/program-seviyesi/kisi?iterasyon=97");
    expect(levelPageHref("program", null)).toBe("/program-seviyesi");
  });

  it("iterasyon parametresi yalnız pozitif tam sayı kabul eder", () => {
    expect(parseIterationParam("97")).toBe(97);
    expect(parseIterationParam(["96", "97"])).toBe(96);
    expect(parseIterationParam("0")).toBeNull();
    expect(parseIterationParam("abc")).toBeNull();
    expect(parseIterationParam(undefined)).toBeNull();
  });
});
