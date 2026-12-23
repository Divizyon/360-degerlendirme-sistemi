import { describe, expect, it } from "vitest";

import { comparePeriods, periodEndIso } from "./comparison-shared";

const period = (title: string, startsAt: string, endsAt: string | null) => ({ title, startsAt, endsAt, publishedAt: "2026-12-23T09:00:00Z" });

describe("comparePeriods", () => {
  it("orders by end, then start, then name; the publication date does not count", () => {
    const spring = period("Bahar Sprint 1", "2026-03-01T09:00:00Z", "2026-03-14T18:00:00Z");
    const third = period("Sprint 3", "2027-01-04T09:00:00Z", "2027-01-08T18:00:00Z");
    const tenth = period("Sprint 10", "2027-01-04T09:00:00Z", "2027-01-08T18:00:00Z");
    const early = period("Uzun", "2026-12-01T09:00:00Z", "2027-01-08T18:00:00Z");
    expect([tenth, third, early, spring].sort(comparePeriods).map((p) => p.title)).toEqual(["Bahar Sprint 1", "Uzun", "Sprint 3", "Sprint 10"]);
  });

  it("falls back to the start when there is no end", () => {
    expect(periodEndIso(period("A", "2026-05-01T09:00:00Z", null))).toBe("2026-05-01T09:00:00Z");
  });
});
