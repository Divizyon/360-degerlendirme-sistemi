import { describe, expect, it } from "vitest";

import {
  hasPeriodListFilters,
  parsePeriodListFilters,
  periodListHref,
} from "./period-list-filters";

describe("parsePeriodListFilters", () => {
  it("reads sprint, team and status", () => {
    expect(
      parsePeriodListFilters({ sprint: "12", team: "3", status: "active" }),
    ).toEqual({ sprintId: 12, teamId: 3, status: "active" });
  });

  it("returns no filters for no parameters", () => {
    expect(parsePeriodListFilters({})).toEqual({});
  });

  it("ignores empty parameters (the form sends them for 'Tümü')", () => {
    expect(parsePeriodListFilters({ sprint: "", team: "", status: "" })).toEqual({});
  });

  it.each(["abc", "0", "-1", "1.5", "12a", "9007199254740993"])(
    "ignores an invalid id %j without failing",
    (id) => {
      expect(parsePeriodListFilters({ sprint: id, team: id, status: "draft" })).toEqual({
        status: "draft",
      });
    },
  );

  // "open" was the old code name of the open status; it is now "active".
  it.each(["open", "Open", "ACTIVE", "deleted"])("ignores an unknown status %j", (status) => {
    expect(parsePeriodListFilters({ sprint: "4", status })).toEqual({ sprintId: 4 });
  });

  it("uses the first value of a repeated parameter", () => {
    expect(
      parsePeriodListFilters({
        sprint: ["5", "6"],
        team: ["x", "7"],
        status: ["closed", "open"],
      }),
    ).toEqual({ sprintId: 5, status: "closed" });
  });

  it("trims spaces around ids", () => {
    expect(parsePeriodListFilters({ sprint: " 8 " })).toEqual({ sprintId: 8 });
  });

  it("ignores parameters it does not know", () => {
    expect(parsePeriodListFilters({ page: "2", team: "9" })).toEqual({ teamId: 9 });
  });
});

describe("hasPeriodListFilters", () => {
  it("is false only when no filter is set", () => {
    expect(hasPeriodListFilters({})).toBe(false);
    expect(hasPeriodListFilters({ teamId: 1 })).toBe(true);
    expect(hasPeriodListFilters({ status: "draft" })).toBe(true);
  });
});

describe("periodListHref", () => {
  it("builds a link with the filters that are set", () => {
    expect(periodListHref({ sprintId: "12", teamId: 3 })).toBe(
      "/donemler?sprint=12&team=3",
    );
    expect(periodListHref({ status: "published" })).toBe("/donemler?status=published");
  });

  it("links to the plain list when nothing is set", () => {
    expect(periodListHref({})).toBe("/donemler");
    expect(periodListHref({ sprintId: "", teamId: "" })).toBe("/donemler");
  });
});
