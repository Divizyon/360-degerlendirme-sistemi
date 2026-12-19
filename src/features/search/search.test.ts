import { describe, expect, it } from "vitest";

import { checkQuery, groupSearchRows, searchPageHref, searchResultHref } from "./search";

describe("checkQuery", () => {
  it("trims and applies the 2–100 character rule like the RPC", () => {
    expect(checkQuery(undefined)).toEqual({ status: "empty" });
    expect(checkQuery("   ")).toEqual({ status: "empty" });
    expect(checkQuery(" a ")).toEqual({ status: "tooShort", query: "a" });
    expect(checkQuery(" de ")).toEqual({ status: "ok", query: "de" });
    expect(checkQuery("x".repeat(101)).status).toBe("tooLong");
    expect(checkQuery(["ali", "veli"])).toEqual({ status: "ok", query: "ali" });
  });
});

describe("searchPageHref", () => {
  it("encodes the query", () => {
    expect(searchPageHref(" Ayşe & Can ")).toBe("/arama?q=Ay%C5%9Fe+%26+Can");
  });
});

describe("searchResultHref", () => {
  it("links each kind to a page the role can open, otherwise null", () => {
    expect(searchResultHref("question", "q1", "program_ekibi")).toBe("/soru-havuzu/q1/duzenle");
    expect(searchResultHref("question", "q1", "direktor")).toBeNull();
    expect(searchResultHref("period", "p1", "program_ekibi")).toBe("/donemler/p1/duzenle");
    expect(searchResultHref("period", "p1", "mentor")).toBe("/ekip-sonuclarim?donem=p1");
    expect(searchResultHref("period", "p1", "katilimci")).toBe("/sonuclarim/p1");
    expect(searchResultHref("team", "7", "direktor")).toBe("/sonuclar/ekipler");
    expect(searchResultHref("team", "7", "katilimci")).toBeNull();
    expect(searchResultHref("user", "u1", "mentor")).toBe("/envanter-gelisimi/u1");
    expect(searchResultHref("user", "u1", "katilimci")).toBeNull();
  });
});

describe("groupSearchRows", () => {
  it("orders groups Kişiler, Ekipler, Sorular, Dönemler, drops empty and unknown kinds", () => {
    const groups = groupSearchRows(
      [
        { kind: "period", id: "p1", title: "Sprint 1", subtitle: "Açık · Sprint 1" },
        { kind: "user", id: "u1", title: "Deniz Ak", subtitle: "Demo Ekip" },
        { kind: "secret", id: "x", title: "?", subtitle: "" },
        { kind: "user", id: "u2", title: "Defne Er", subtitle: "" },
      ],
      "katilimci",
    );
    expect(groups.map((g) => g.label)).toEqual(["Kişiler", "Dönemler"]);
    expect(groups[0]!.items.map((i) => i.title)).toEqual(["Deniz Ak", "Defne Er"]);
    expect(groups[1]!.items[0]!.href).toBe("/sonuclarim/p1");
  });
});
