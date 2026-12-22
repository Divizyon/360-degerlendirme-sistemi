import { describe, expect, it } from "vitest";

import {
  hasPeriodListFilters,
  parsePeriodListFilters,
  parsePeriodListView,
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

  it("reads donem alongside sprint, team and status and ignores invalid donem", () => {
    expect(
      parsePeriodListFilters({ donem: "2", sprint: "12", team: "3", status: "active" }),
    ).toEqual({ iterationId: 2, sprintId: 12, teamId: 3, status: "active" });

    expect(parsePeriodListFilters({ donem: "0" })).toEqual({});
    expect(parsePeriodListFilters({ donem: "abc" })).toEqual({});
  });

  it("preserves donem, gorunum=tablo and query alongside filters, omitting default kart", () => {
    expect(periodListHref({ view: "tablo" })).toBe("/donemler?gorunum=tablo");
    expect(periodListHref({ view: "kart" })).toBe("/donemler");
    expect(
      periodListHref({
        iterationId: 2,
        sprintId: 12,
        teamId: 3,
        status: "active",
        query: "çınar",
        view: "tablo",
      }),
    ).toBe("/donemler?donem=2&sprint=12&team=3&status=active&q=%C3%A7%C4%B1nar&gorunum=tablo");
  });
});

describe("parsePeriodListView", () => {
  it("defaults to kart when missing or invalid", () => {
    expect(parsePeriodListView({})).toBe("kart");
    expect(parsePeriodListView({ gorunum: "" })).toBe("kart");
    expect(parsePeriodListView({ gorunum: "liste" })).toBe("kart");
    expect(parsePeriodListView({ gorunum: "TABLO" })).toBe("kart");
  });

  it("reads kart and tablo and takes the first repeated value", () => {
    expect(parsePeriodListView({ gorunum: "kart" })).toBe("kart");
    expect(parsePeriodListView({ gorunum: "tablo" })).toBe("tablo");
    expect(parsePeriodListView({ gorunum: ["tablo", "kart"] })).toBe("tablo");
  });
});
