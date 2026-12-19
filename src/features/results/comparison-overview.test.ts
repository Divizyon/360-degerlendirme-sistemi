import { describe, expect, it } from "vitest";

import {
  buildOverallTrend,
  choosePeriodPair,
  countCommonCompetencies,
  MAX_TREND_PERIODS,
  orderOlderFirst,
  orderPickerPeriods,
  trendPeriodIds,
} from "./comparison-overview";
import type { MyOverallScore } from "./my-period-scores";

// Newest first, as getMyResultPeriodsData returns them.
const periods = [
  { id: "p5", title: "Sprint 5" },
  { id: "p4", title: "Sprint 4" },
  { id: "p3", title: "Sprint 3" },
];

describe("choosePeriodPair", () => {
  const pair = (firstId: string, secondId: string, samePeriod = false) => ({
    firstId,
    secondId,
    samePeriod,
  });

  it("opens with the two newest periods, older first", () => {
    expect(choosePeriodPair(periods, null, null)).toEqual(pair("p4", "p5"));
  });

  it("keeps an older-first pair and swaps a newer-first one (difference = newer − older)", () => {
    expect(choosePeriodPair(periods, "p3", "p5")).toEqual(pair("p3", "p5"));
    expect(choosePeriodPair(periods, "p5", "p3")).toEqual(pair("p3", "p5"));
  });

  it("marks the same period twice", () => {
    expect(choosePeriodPair(periods, "p4", "p4")).toEqual(pair("p4", "p4", true));
  });

  it("with only Önceki, takes the next newer period as Sonraki", () => {
    expect(choosePeriodPair(periods, "p3", null)).toEqual(pair("p3", "p4"));
  });

  it("with only Sonraki, takes the next older period as Önceki", () => {
    expect(choosePeriodPair(periods, null, "p4")).toEqual(pair("p3", "p4"));
  });

  it("uses the other neighbour when the given period is at the end of the list", () => {
    // The newest period cannot be Önceki, the oldest cannot be Sonraki.
    expect(choosePeriodPair(periods, "p5", null)).toEqual(pair("p4", "p5"));
    expect(choosePeriodPair(periods, null, "p3")).toEqual(pair("p3", "p4"));
  });
});

describe("orderOlderFirst", () => {
  it("keeps an older-first pair as it is", () => {
    expect(orderOlderFirst(periods, "p3", "p5")).toEqual({ firstId: "p3", secondId: "p5" });
  });

  it("swaps a newer-first pair, so the difference is newer − older", () => {
    expect(orderOlderFirst(periods, "p5", "p3")).toEqual({ firstId: "p3", secondId: "p5" });
  });

  it("leaves unknown ids in place", () => {
    expect(orderOlderFirst(periods, "x", "p3")).toEqual({ firstId: "x", secondId: "p3" });
  });
});

describe("countCommonCompetencies", () => {
  const cell = (difference: number | null) => ({
    relation: "self" as const,
    first: null,
    second: null,
    difference,
    reason: difference === null ? "Bu dönemlerden birinde veri yok." : null,
  });

  it("counts competencies with a difference in at least one relation", () => {
    const rows = [
      { competencyId: "a", competencyName: "A", cells: [cell(0.2), cell(null)] },
      { competencyId: "b", competencyName: "B", cells: [cell(null), cell(0)] },
      { competencyId: "c", competencyName: "C", cells: [cell(null), cell(null)] },
    ];
    expect(countCommonCompetencies({ rows })).toBe(2);
  });

  it("is 0 with no rows", () => {
    expect(countCommonCompetencies({ rows: [] })).toBe(0);
  });
});

describe("buildOverallTrend", () => {
  it("lists periods oldest first with their scores", () => {
    const scores = new Map<string, MyOverallScore>([
      ["p3", { status: "scored", score: 3.4 }],
      ["p4", { status: "scored", score: 3.7 }],
      ["p5", { status: "scored", score: 4 }],
    ]);
    expect(buildOverallTrend(periods, scores).map((point) => [point.title, point.score])).toEqual([
      ["Sprint 3", 3.4],
      ["Sprint 4", 3.7],
      ["Sprint 5", 4],
    ]);
  });

  it("never turns a hidden, not computed or missing score into 0", () => {
    const scores = new Map<string, MyOverallScore>([
      ["p3", { status: "hidden" }],
      ["p4", { status: "not_computed" }],
    ]);
    expect(buildOverallTrend(periods, scores)).toEqual([
      { periodId: "p3", title: "Sprint 3", score: null, status: "hidden" },
      { periodId: "p4", title: "Sprint 4", score: null, status: "not_computed" },
      { periodId: "p5", title: "Sprint 5", score: null, status: "not_loaded" },
    ]);
  });

  it("keeps only the newest MAX_TREND_PERIODS periods", () => {
    const many = Array.from({ length: MAX_TREND_PERIODS + 2 }, (_, index) => ({
      id: `p${index}`,
      title: `Dönem ${index}`,
    }));
    const trend = buildOverallTrend(many, new Map());
    expect(trend).toHaveLength(MAX_TREND_PERIODS);
    // Newest (p0) is last on the line.
    expect(trend.at(-1)?.periodId).toBe("p0");
    expect(trendPeriodIds(many)).toHaveLength(MAX_TREND_PERIODS);
  });
});

describe("orderPickerPeriods (rev29)", () => {
  // Newest first, as the loader returns them.
  const list = [{ id: "p5" }, { id: "p4" }, { id: "p3" }, { id: "p2" }];
  const ids = (rows: ReturnType<typeof orderPickerPeriods>) =>
    rows.map(({ period, taken }) => `${period.id}${taken ? "*" : ""}`);

  it("offers older periods first for ○ and keeps the newer ones selectable", () => {
    expect(ids(orderPickerPeriods(list, "p4", "first"))).toEqual(["p3", "p2", "p5", "p4*"]);
  });

  it("offers newer periods first for ●", () => {
    expect(ids(orderPickerPeriods(list, "p3", "second"))).toEqual(["p5", "p4", "p2", "p3*"]);
  });

  it("marks only the other side's period as taken, and none without a choice", () => {
    expect(ids(orderPickerPeriods(list, null, "first"))).toEqual(["p5", "p4", "p3", "p2"]);
    expect(ids(orderPickerPeriods(list, "unknown", "second"))).toEqual(["p5", "p4", "p3", "p2"]);
  });
});
