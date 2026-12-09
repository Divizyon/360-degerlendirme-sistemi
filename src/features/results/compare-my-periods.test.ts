import { describe, expect, it } from "vitest";

import { formatDifference, compareMyPeriods } from "./compare-my-periods";
import type {
  MyPeriodResultView,
  MyRelationCell,
  MyCompetencyResultView,
} from "./load-my-results";

const RELATIONS = ["self", "teammate", "mentor", "program_team"] as const;

function relationCell(
  relation: MyRelationCell["relation"],
  status: MyRelationCell["status"],
  score: number | null,
  raters: MyRelationCell["raters"] = [],
): MyRelationCell {
  return {
    relation,
    status,
    score,
    raterCount: null,
    raters,
  };
}

function competency(
  id: string,
  name: string,
  relations: MyRelationCell[] = [],
): MyCompetencyResultView {
  return { id, name, relations, comments: [] };
}

function period(id: string, competencies: MyCompetencyResultView[] = []): MyPeriodResultView {
  return { period: { id, title: id }, competencies };
}

function scoredPeriod(id: string, score: number, relation: MyRelationCell["relation"] = "self") {
  return period(id, [competency("competency-1", "Yetkinlik", [relationCell(relation, "scored", score)])]);
}

function comparisonCell(result: ReturnType<typeof compareMyPeriods>, relation = "self") {
  return result.rows[0]?.cells.find((cell) => cell.relation === relation);
}

describe("compareMyPeriods", () => {
  it("compares overall scores using the rounded displayed values", () => {
    const result = compareMyPeriods(
      period("first"),
      period("second"),
      {
        first: { status: "scored", score: 3.04 },
        second: { status: "scored", score: 3.46 },
      },
    );

    expect(result.overall?.difference).toBe(0.5);
  });

  it("hides an overall score when either period is hidden", () => {
    const result = compareMyPeriods(
      period("first"),
      period("second"),
      {
        first: { status: "hidden" },
        second: { status: "scored", score: 3.46 },
      },
    );

    expect(result.overall).toMatchObject({
      first: null,
      second: 3.46,
      difference: null,
      reason: "Yeterli yanıt yok.",
    });
  });

  it("reports missing data when an overall score was not computed", () => {
    const result = compareMyPeriods(
      period("first"),
      period("second"),
      {
        first: { status: "scored", score: 3.04 },
        second: { status: "not_computed" },
      },
    );

    expect(result.overall).toMatchObject({
      first: 3.04,
      second: null,
      difference: null,
      reason: "Bu dönemlerden birinde veri yok.",
    });
  });

  it("returns a null overall comparison when no overall scores are provided", () => {
    const result = compareMyPeriods(period("first"), period("second"));

    expect(result.overall).toBeNull();
  });

  it.each([
    [3.04, 3.46, 0.5],
    [3.1, 3.4, 0.3],
    [4.15, 3.85, -0.3],
    [4.2, 4.2, 0],
  ])("subtracts the rounded first score from the rounded second score: %s → %s", (first, second, expected) => {
    const result = compareMyPeriods(scoredPeriod("first", first), scoredPeriod("second", second));

    expect(comparisonCell(result)?.difference).toBe(expected);
  });

  it("uses a null difference and no-data reason for no evaluation or a missing competency", () => {
    const noEvaluation = compareMyPeriods(
      period("first", [
        competency("competency-1", "Yetkinlik", [relationCell("self", "no_evaluation", null)]),
      ]),
      scoredPeriod("second", 3.5),
    );
    const missingCompetency = compareMyPeriods(scoredPeriod("first", 3.5), period("second"));

    for (const result of [noEvaluation, missingCompetency]) {
      expect(comparisonCell(result)).toMatchObject({
        difference: null,
        reason: "Bu dönemlerden birinde veri yok.",
      });
    }
  });

  it("hides an insufficient response score and does not reveal it through a difference", () => {
    const result = compareMyPeriods(
      period("first", [
        competency("competency-1", "Yetkinlik", [
          relationCell("teammate", "insufficient_responses", 4.7),
        ]),
      ]),
      scoredPeriod("second", 2.5, "teammate"),
    );

    expect(comparisonCell(result, "teammate")).toMatchObject({
      first: null,
      second: 2.5,
      difference: null,
      reason: "Yeterli yanıt yok.",
    });
  });

  it("compares a mentor's combined score and ignores individual rater scores", () => {
    const result = compareMyPeriods(
      period("first", [
        competency("competency-1", "Yetkinlik", [
          relationCell("mentor", "scored", 3.04, [
            { raterName: "Mentor A", score: 1 },
            { raterName: "Mentor B", score: 5 },
          ]),
        ]),
      ]),
      period("second", [
        competency("competency-1", "Yetkinlik", [
          relationCell("mentor", "scored", 3.46, [{ raterName: "Mentor C", score: 5 }]),
        ]),
      ]),
    );

    expect(comparisonCell(result, "mentor")).toMatchObject({
      first: 3.04,
      second: 3.46,
      difference: 0.5,
      reason: null,
    });
  });

  it("merges competencies by id, uses the second name, sorts in Turkish, and orders relation cells", () => {
    const first = period("first", [
      competency("z", "Açıklık", [relationCell("self", "scored", 4)]),
      competency("a", "Cesaret", [relationCell("self", "scored", 3)]),
    ]);
    const second = period("second", [
      competency("m", "Beceri", [relationCell("self", "scored", 5)]),
      competency("a", "Çözüm", [relationCell("self", "scored", 3.5)]),
    ]);

    const result = compareMyPeriods(first, second);

    expect(result.rows.map(({ competencyName }) => competencyName)).toEqual([
      "Açıklık",
      "Beceri",
      "Çözüm",
    ]);
    expect(result.rows.map(({ competencyId }) => competencyId)).toEqual(["z", "m", "a"]);
    expect(result.rows.every((row) => row.cells.map((cell) => cell.relation).join(",") === RELATIONS.join(",")))
      .toBe(true);
  });

  it("sorts Cesaret before Çalışma using Turkish collation, independently of ids", () => {
    const first = period("first", [
      competency("a", "Çalışma"),
      competency("z", "Cesaret"),
    ]);
    const second = period("second", [
      competency("z", "Cesaret"),
      competency("a", "Çalışma"),
    ]);

    const result = compareMyPeriods(first, second);

    expect(result.rows.map(({ competencyName }) => competencyName)).toEqual([
      "Cesaret",
      "Çalışma",
    ]);
    expect(result.rows.map(({ competencyId }) => competencyId)).toEqual(["z", "a"]);
  });
});

describe("formatDifference", () => {
  it.each([
    [0.5, "+0,5"],
    [-0.3, "−0,3"],
    [0, "0,0"],
    [-0.04, "0,0"],
  ])("formats %s as %s", (difference, expected) => {
    expect(formatDifference(difference)).toBe(expected);
  });
});
