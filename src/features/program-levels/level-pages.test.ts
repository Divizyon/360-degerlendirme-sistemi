import { describe, expect, it } from "vitest";

import {
  LEVEL_PAGES,
  levelPageHref,
  OTHER_SCOPE,
  parseIterationParam,
  parseResultsReturn,
  resultsBackHref,
} from "./level-pages";

describe("level pages", () => {
  it("iki sayfanın adı ve yolu ayrıdır, biri diğerine geçer", () => {
    expect(LEVEL_PAGES.program).toEqual({ title: "Program Seviyesi Belirleme", readOnlyTitle: "Program Seviyesi", href: "/program-seviyesi" });
    expect(LEVEL_PAGES.person).toEqual({ title: "Kişi Seviyesi Belirleme", readOnlyTitle: "Kişi Seviyesi", href: "/program-seviyesi/kisi" });
    expect(OTHER_SCOPE.program).toBe("person");
    expect(OTHER_SCOPE.person).toBe("program");
  });

  it("geçiş bağlantısı seçili iterasyonu ve dönülecek sprint/sekmeyi korur", () => {
    expect(levelPageHref("person", 97)).toBe("/program-seviyesi/kisi?iterasyon=97");
    expect(levelPageHref("program", null)).toBe("/program-seviyesi");
    expect(levelPageHref("program", 97, { sprintId: 124, tab: "people" })).toBe(
      "/program-seviyesi?iterasyon=97&sprint=124&sekme=kisiler",
    );
  });

  it("geri bağlantısı adresteki sprint ve sekmeye, yoksa Sonuçlar sayfasına döner", () => {
    expect(resultsBackHref(parseResultsReturn({ sprint: "124", sekme: "kisiler" }))).toBe(
      "/sonuclar/ekipler?sprint=124&sekme=kisiler",
    );
    expect(resultsBackHref(parseResultsReturn({ sprint: "124" }))).toBe("/sonuclar/ekipler?sprint=124");
    expect(resultsBackHref(parseResultsReturn({ sprint: "124", ekip: "20", sekme: "kisiler" }))).toBe(
      "/sonuclar/ekipler?sprint=124&ekip=20&sekme=kisiler",
    );
    expect(levelPageHref("person", 97, { sprintId: 124, tab: "overview", teamId: 20 })).toBe(
      "/program-seviyesi/kisi?iterasyon=97&sprint=124&ekip=20",
    );
    expect(resultsBackHref(parseResultsReturn({}))).toBe("/sonuclar/ekipler");
    expect(resultsBackHref(parseResultsReturn({ sprint: "abc", sekme: "x" }))).toBe("/sonuclar/ekipler");
  });

  it("iterasyon parametresi yalnız pozitif tam sayı kabul eder", () => {
    expect(parseIterationParam("97")).toBe(97);
    expect(parseIterationParam(["96", "97"])).toBe(96);
    expect(parseIterationParam("0")).toBeNull();
    expect(parseIterationParam("abc")).toBeNull();
    expect(parseIterationParam(undefined)).toBeNull();
  });
});
