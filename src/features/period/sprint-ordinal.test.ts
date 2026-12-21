import { describe, expect, it } from "vitest";

import { sprintDisplayName, sprintOrdinal, sprintOrdinalLabel, sprintOrdinals } from "./sprint-ordinal";

const sprints = [
  { id: 11, startsOn: "2026-12-07" },
  { id: 9, startsOn: "2026-11-23" },
  { id: 12, startsOn: "2026-12-14" },
  { id: 10, startsOn: "2026-11-30" },
];

describe("sprintOrdinals / sprintOrdinal", () => {
  it("numbers sprints by start date from 1, whatever the id order", () => {
    expect([...sprintOrdinals(sprints)]).toEqual([
      [9, 1],
      [10, 2],
      [11, 3],
      [12, 4],
    ]);
    expect(sprintOrdinal(sprints, 11)).toBe(3);
    expect(sprintOrdinal(sprints, 99)).toBeNull();
  });

  it("uses the id when two sprints start the same day", () => {
    expect(sprintOrdinal([{ id: 5, startsOn: "2026-01-01" }, { id: 4, startsOn: "2026-01-01" }], 5)).toBe(2);
  });

  it("puts sprints without a start date last", () => {
    expect(sprintOrdinal([{ id: 1, startsOn: null }, { id: 2, startsOn: "2026-01-01" }], 1)).toBe(2);
  });
});

describe("sprintDisplayName", () => {
  it("joins number and name", () => {
    expect(sprintOrdinalLabel(2)).toBe("Sprint 2");
    expect(sprintDisplayName(1, "Divizyon Günlüğü")).toBe("Sprint 1 · Divizyon Günlüğü");
  });

  it("does not repeat an old 'Sprint N' name and handles missing parts", () => {
    expect(sprintDisplayName(3, "Sprint 3")).toBe("Sprint 3");
    expect(sprintDisplayName(3, " ")).toBe("Sprint 3");
    expect(sprintDisplayName(null, "Marketplace")).toBe("Marketplace");
  });
});
