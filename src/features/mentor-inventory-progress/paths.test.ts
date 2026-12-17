import { describe, expect, it } from "vitest";

import { memberDetailHref, teamProgressHref } from "./paths";

describe("teamProgressHref", () => {
  it("builds the member view by default", () => {
    expect(teamProgressHref(null)).toBe("/envanter-gelisimi");
    expect(teamProgressHref("2-10")).toBe("/envanter-gelisimi?grup=2-10");
  });

  it("adds the section view and the chosen section", () => {
    expect(teamProgressHref("2-10", { sectionView: true, section: "Problem çözme" })).toBe(
      "/envanter-gelisimi?grup=2-10&gorunum=bolum&bolum=Problem+%C3%A7%C3%B6zme",
    );
  });

  it("drops the section when the member view is asked", () => {
    expect(teamProgressHref("2-10", { section: "X" })).toBe("/envanter-gelisimi?grup=2-10");
  });
});

describe("memberDetailHref", () => {
  it("builds the member page with its group and filter", () => {
    expect(memberDetailHref("abc", "2-10")).toBe("/envanter-gelisimi/abc?grup=2-10");
    expect(memberDetailHref("abc", "2-10", { onlyChanged: true })).toBe(
      "/envanter-gelisimi/abc?grup=2-10&cevap=degisen",
    );
  });
});
