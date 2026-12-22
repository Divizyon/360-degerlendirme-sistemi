import { describe, expect, it } from "vitest";

import { parseSprintId, sprintPageHref, sprintPageSubtitle } from "./sprint-page";

describe("sprintPageHref", () => {
  it("keeps the program period for the back link", () => {
    expect(sprintPageHref(3, 7)).toBe("/donemler/sprint/3?donem=7");
    expect(sprintPageHref(3, null)).toBe("/donemler/sprint/3");
  });
});

describe("parseSprintId", () => {
  it("accepts positive whole numbers only", () => {
    expect(parseSprintId("12")).toBe(12);
    expect(parseSprintId("0")).toBeNull();
    expect(parseSprintId("-1")).toBeNull();
    expect(parseSprintId("3a")).toBeNull();
    expect(parseSprintId("99999999999999999999")).toBeNull();
  });
});

describe("sprintPageSubtitle", () => {
  it("joins program period, short dates and scope", () => {
    expect(
      sprintPageSubtitle("Güz 2026 Dönemi", {
        startsAt: "2026-12-21T06:00:00Z",
        endsAt: "2026-12-25T20:59:00Z",
        scopeText: "4 squad • 46 kişi",
      }),
    ).toBe("Güz 2026 Dönemi · 21–25 Ara · 4 squad • 46 kişi");
  });

  it("leaves out what is missing", () => {
    expect(sprintPageSubtitle(null, null)).toBe("");
    expect(sprintPageSubtitle("Güz 2026 Dönemi", null)).toBe("Güz 2026 Dönemi");
  });
});
