import { describe, expect, it } from "vitest";

import { comparableRelations, defaultRelation, mapPoint, mapShape, mapTabs } from "./competency-map";
import type { CompetencyChartRow } from "./my-competency-chart-data";

function row(teammate: number | null | "hidden", mentor: number | null): CompetencyChartRow {
  const peer = teammate === "hidden" ? null : teammate;
  return {
    competencyId: "c",
    name: "İletişim",
    scores: { self: 4, teammate: peer, mentor, program_team: null },
    statuses: {
      self: "scored",
      teammate: teammate === "hidden" ? "insufficient_responses" : peer === null ? "no_evaluation" : "scored",
      mentor: mentor === null ? "no_evaluation" : "scored",
      program_team: "no_evaluation",
    },
  };
}

describe("mapPoint", () => {
  it("puts the first competency at the top and scales the score to the radius", () => {
    expect(mapPoint(0, 4, 5, 40)).toEqual({ x: 50, y: 10 });
    expect(mapPoint(1, 4, 2.5, 40)).toEqual({ x: 70, y: 50 });
    expect(mapPoint(2, 4, 0, 40)).toEqual({ x: 50, y: 50 });
  });
});

describe("mapShape", () => {
  it("closes the shape when every competency has a score", () => {
    const shape = mapShape([4, 3, 5], 40);

    expect(shape.closed).toBe(true);
    expect(shape.points).toHaveLength(3);
    expect(shape.edges).toHaveLength(3);
  });

  it("does not draw an edge across a missing score", () => {
    const shape = mapShape([4, null, 5, 3], 40);

    expect(shape.closed).toBe(false);
    expect(shape.points).toHaveLength(3);
    expect(shape.edges).toHaveLength(2);
  });
});

describe("comparable relations", () => {
  it("leaves out relations without any evaluation and starts with one that has a score", () => {
    expect(comparableRelations([row("hidden", 4), row("hidden", null)])).toEqual(["teammate", "mentor"]);
    expect(defaultRelation([row("hidden", 4)])).toBe("mentor");
    expect(defaultRelation([row(4, 4)])).toBe("teammate");
    expect(defaultRelation([row("hidden", null)])).toBe("teammate");
    expect(defaultRelation([row(null, null)])).toBeNull();
  });
});

describe("map tabs (Efe rev28)", () => {
  it("always offers Program ekibi, passive when there is no program team evaluation", () => {
    expect(mapTabs([row(4, 4)])).toEqual([
      { relation: "teammate", available: true },
      { relation: "mentor", available: true },
      { relation: "program_team", available: false },
    ]);
  });

  it("makes Program ekibi selectable once it has an evaluation", () => {
    const withProgramTeam: CompetencyChartRow = {
      ...row(null, 4),
      scores: { self: 4, teammate: null, mentor: 4, program_team: 3.5 },
      statuses: { self: "scored", teammate: "no_evaluation", mentor: "scored", program_team: "scored" },
    };
    expect(mapTabs([withProgramTeam])).toEqual([
      { relation: "mentor", available: true },
      { relation: "program_team", available: true },
    ]);
  });
});
