import { describe, expect, it } from "vitest";

import type { CompetencyTrendPeriodPoint } from "./competency-trend";
import { pairPoints, trendPairs } from "./competency-trend-pairs";

const p = (title: string) => ({ periodTitle: title }) as CompetencyTrendPeriodPoint;

describe("trendPairs", () => {
  it("offers no pair with fewer than two periods", () => {
    expect(trendPairs([])).toEqual([]);
    expect(trendPairs([p("Başlangıç")])).toEqual([]);
  });

  it("offers only first ↔ last with two periods", () => {
    expect(trendPairs([p("Başlangıç"), p("Sprint 1")])).toEqual([
      { id: "first-last", label: "Başlangıç ↔ Sprint 1" },
    ]);
  });

  it("adds previous ↔ last from three periods", () => {
    expect(trendPairs([p("Başlangıç"), p("Sprint 1"), p("Sprint 2"), p("Sprint 3")])).toEqual([
      { id: "first-last", label: "Başlangıç ↔ Sprint 3" },
      { id: "previous-last", label: "Sprint 2 ↔ Sprint 3" },
    ]);
  });
});

describe("pairPoints", () => {
  const all = [p("A"), p("B"), p("C")];

  it("keeps every period for first ↔ last", () => {
    expect(pairPoints(all, "first-last")).toEqual(all);
  });

  it("keeps the last two periods for previous ↔ last", () => {
    expect(pairPoints(all, "previous-last").map((x) => x.periodTitle)).toEqual(["B", "C"]);
  });

  it("falls back to every period when previous ↔ last is not available", () => {
    const two = [p("A"), p("B")];
    expect(pairPoints(two, "previous-last")).toEqual(two);
  });
});
