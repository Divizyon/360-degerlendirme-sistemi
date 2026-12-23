import { describe, expect, it } from "vitest";

import { buildScoreTrend } from "./my-score-trend";

const periods = [
  { id: "c", title: "SPR-03" },
  { id: "b", title: "SPR-02" },
  { id: "a", title: "SPR-01" },
];

describe("buildScoreTrend", () => {
  it("returns oldest first, with the change of the shown scores", () => {
    const trend = buildScoreTrend(periods, [
      { status: "scored", score: 4.04 },
      { status: "scored", score: 3.76 },
      { status: "scored", score: 3.5 },
    ]);
    expect(trend.map((point) => [point.title, point.change])).toEqual([
      ["SPR-01", null],
      ["SPR-02", 0.3],
      ["SPR-03", 0.2],
    ]);
  });

  it("leaves out periods without a score and does not compare across them", () => {
    const trend = buildScoreTrend(periods, [
      { status: "scored", score: 4 },
      { status: "not_computed" },
      { status: "scored", score: 3 },
    ]);
    expect(trend.map((point) => [point.periodId, point.change])).toEqual([
      ["a", null],
      ["c", null],
    ]);
  });

  it("is empty without periods", () => {
    expect(buildScoreTrend([], [])).toEqual([]);
  });
});
