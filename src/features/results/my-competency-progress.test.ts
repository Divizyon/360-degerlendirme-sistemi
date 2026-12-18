import { describe, expect, it } from "vitest";

import type { Relation } from "./calculate-results";
import {
  buildMyCompetencyProgress,
  type MyProgressCell,
} from "./my-competency-progress";
import type {
  MyCompetencyResultView,
  MyPeriodResultView,
  MyRelationCell,
} from "./load-my-results";

function relationCell(
  relation: Relation,
  status: MyRelationCell["status"],
  score: number | null,
  raters: MyRelationCell["raters"] = [],
): MyRelationCell {
  return { relation, status, score, raterCount: null, raters };
}

function competency(
  id: string,
  name: string,
  relations: MyRelationCell[],
): MyCompetencyResultView {
  return { id, name, relations, comments: [] };
}

function period(id: string, competencies: MyCompetencyResultView[]): MyPeriodResultView {
  return { period: { id, title: id }, competencies };
}

function scoredPeriod(id: string, score: number, relation: Relation = "self") {
  return period(id, [competency("competency-1", "Yetkinlik", [relationCell(relation, "scored", score)])]);
}

function resultCell(cells: MyProgressCell[] | undefined, periodId: string) {
  return cells?.find((cell) => cell.periodId === periodId);
}

describe("buildMyCompetencyProgress", () => {
  it("uses the rounded difference from the oldest to newest period and ignores middle periods", () => {
    const result = buildMyCompetencyProgress(
      [
        scoredPeriod("oldest", 3.04),
        scoredPeriod("middle-1", 4.9),
        scoredPeriod("middle-2", 1.2),
        scoredPeriod("newest", 3.46),
      ],
      "self",
    );

    expect(result.rows[0]).toMatchObject({ difference: 0.5 });
  });

  it("has no difference when a middle period has no evaluation", () => {
    const result = buildMyCompetencyProgress(
      [
        scoredPeriod("first", 3),
        period("middle", [
          competency("competency-1", "Yetkinlik", [relationCell("self", "no_evaluation", null)]),
        ]),
        scoredPeriod("last", 3.2),
      ],
      "self",
    );

    expect(result.rows[0]).toMatchObject({
      difference: null,
      reason: "Bu dönemlerden birinde veri yok.",
    });
  });

  it("uses the hidden-response reason when a middle peer period is insufficient", () => {
    const result = buildMyCompetencyProgress(
      [
        scoredPeriod("first", 3, "teammate"),
        period("middle", [
          competency("competency-1", "Yetkinlik", [
            relationCell("teammate", "insufficient_responses", 4.8),
          ]),
        ]),
        scoredPeriod("last", 3.5, "teammate"),
      ],
      "teammate",
    );

    expect(result.rows[0]).toMatchObject({
      difference: null,
      reason: "Yeterli yanıt yok.",
    });
  });

  it("computes the difference from the endpoints when every period is scored", () => {
    const result = buildMyCompetencyProgress(
      [scoredPeriod("first", 3), scoredPeriod("middle", 2), scoredPeriod("last", 3.5)],
      "self",
    );

    expect(result.rows[0]).toMatchObject({ difference: 0.5, reason: null });
  });

  it.each([
    [3, 3.5, 0.5],
    [3, 3.4, 0.4],
    [3, 2.4, -0.6],
    [3, 3, 0],
  ])("works out newest − oldest with no progress mark (%s to %s)", (first, last, difference) => {
    const result = buildMyCompetencyProgress(
      [scoredPeriod("first", first), scoredPeriod("last", last)],
      "self",
    );

    expect(result.rows[0].difference).toBe(difference);
    // T7.1.1-02 (Kararlar 5): the 0,5 "İlerleme" mark is gone.
    expect(result.rows[0]).not.toHaveProperty("progress");
  });

  it("uses the selected relation and combined mentor scores, not rater scores", () => {
    const first = period("first", [
      competency("competency-1", "Yetkinlik", [
        relationCell("self", "scored", 1),
        relationCell("mentor", "scored", 3.04, [
          { raterName: "Mentor A", score: 1 },
          { raterName: "Mentor B", score: 5 },
        ]),
      ]),
    ]);
    const last = period("last", [
      competency("competency-1", "Yetkinlik", [
        relationCell("self", "scored", 5),
        relationCell("mentor", "scored", 3.46, [{ raterName: "Mentor C", score: 5 }]),
      ]),
    ]);

    const result = buildMyCompetencyProgress([first, last], "mentor");

    expect(result.rows[0]).toMatchObject({
      difference: 0.5,
      cells: [
        { score: 3.04 },
        { score: 3.46 },
      ],
    });
  });

  it("does not calculate a difference when an endpoint has no evaluation", () => {
    const result = buildMyCompetencyProgress(
      [
        period("first", [competency("competency-1", "Yetkinlik", [])]),
        scoredPeriod("last", 4),
      ],
      "self",
    );
    const row = result.rows[0];

    expect(row).toMatchObject({
      difference: null,
      reason: "Bu dönemlerden birinde veri yok.",
    });
    expect(resultCell(row?.cells, "first")).toEqual({
      periodId: "first",
      status: "no_evaluation",
      score: null,
    });
  });

  it("uses the no-data reason when an endpoint explicitly has no_evaluation", () => {
    const first = period("first", [
      competency("competency-1", "Yetkinlik", [relationCell("self", "no_evaluation", null)]),
    ]);
    const result = buildMyCompetencyProgress([first, scoredPeriod("last", 4)], "self");

    expect(result.rows[0]).toMatchObject({
      difference: null,
      reason: "Bu dönemlerden birinde veri yok.",
    });
    expect(result.rows[0]?.cells[0]).toEqual({
      periodId: "first",
      status: "no_evaluation",
      score: null,
    });
  });

  it("does not reveal an insufficient peer score or calculate its difference", () => {
    const first = period("first", [
      competency("competency-1", "Yetkinlik", [
        relationCell("teammate", "insufficient_responses", 4.8),
      ]),
    ]);
    const result = buildMyCompetencyProgress([first, scoredPeriod("last", 4, "teammate")], "teammate");
    const row = result.rows[0];

    expect(row).toMatchObject({ difference: null, reason: "Yeterli yanıt yok." });
    expect(resultCell(row?.cells, "first")).toEqual({
      periodId: "first",
      status: "insufficient_responses",
      score: null,
    });
  });

  it("merges competencies by id, takes the newest name, and sorts with Turkish collation", () => {
    const result = buildMyCompetencyProgress(
      [
        period("first", [
          competency("a", "Çalışma", [relationCell("self", "scored", 3)]),
          competency("z", "Önceki ad", [relationCell("self", "scored", 3)]),
        ]),
        period("last", [
          competency("z", "Cesaret", [relationCell("self", "scored", 3)]),
          competency("a", "Çalışma", [relationCell("self", "scored", 3)]),
        ]),
      ],
      "self",
    );

    expect(result.rows.map(({ competencyName }) => competencyName)).toEqual(["Cesaret", "Çalışma"]);
    expect(result.rows.map(({ competencyId }) => competencyId)).toEqual(["z", "a"]);
  });
});
