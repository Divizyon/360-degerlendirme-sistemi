import { describe, expect, it } from "vitest";

import { parseSprintId, sprintPageHref, sprintPageSprint, sprintPageSubtitle } from "./sprint-page";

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

describe("sprintPageSprint", () => {
  const ITERATION_SPRINTS = [
    { id: 11, name: "Divizyon Günlüğü", startsOn: "2026-11-02", endsOn: "2026-11-13" },
    { id: 12, name: "Sprint 2", startsOn: "2026-11-16", endsOn: "2026-11-27" },
  ];
  const PERIODS = [
    { sprintId: 11, sprintName: "Divizyon Günlüğü" },
    { sprintId: 4, sprintName: "Seed Sprint 3" },
    { sprintId: 4, sprintName: "Seed Sprint 3" },
    { sprintId: null, sprintName: "" },
  ];

  it("names a sprint of the program period with its ordinal", () => {
    expect(sprintPageSprint(11, ITERATION_SPRINTS, PERIODS)).toEqual({ id: 11, name: "Sprint 1 · Divizyon Günlüğü" });
    expect(sprintPageSprint(12, ITERATION_SPRINTS, [])).toEqual({ id: 12, name: "Sprint 2" });
  });

  it("opens a sprint outside the program period that has periods, by their sprint name, no ordinal", () => {
    expect(sprintPageSprint(4, ITERATION_SPRINTS, PERIODS)).toEqual({ id: 4, name: "Seed Sprint 3" });
    expect(sprintPageSprint(4, [], [{ sprintId: 4, sprintName: "  " }, { sprintId: 4, sprintName: " Sprint 4 " }])).toEqual({
      id: 4,
      name: "Sprint 4",
    });
  });

  it("finds nothing for a sprint in neither list", () => {
    expect(sprintPageSprint(99, ITERATION_SPRINTS, PERIODS)).toBeNull();
    expect(sprintPageSprint(4, [], [])).toBeNull();
  });
});
