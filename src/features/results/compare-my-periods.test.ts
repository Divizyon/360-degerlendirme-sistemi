import { describe, expect, it } from "vitest";

import {
  CHANGE_LABELS,
  changeDirection,
  COMPARISON_REASONS,
  describeChange,
  formatDifference,
  compareMyPeriods,
} from "./compare-my-periods";
import type { MyTypeScore } from "./my-period-scores";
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

describe("changeDirection (US 7.1.1 AC3, Kararlar 5)", () => {
  it.each([
    [0.1, "increase", "Artış"],
    [-0.1, "decrease", "Azalış"],
    [0, "unchanged", "Değişmedi"],
  ] as const)("%s is %s (%s)", (difference, direction, label) => {
    expect(changeDirection(difference)).toBe(direction);
    expect(CHANGE_LABELS[direction]).toBe(label);
  });

  it("uses 0 as the threshold, not 0,5", () => {
    expect(changeDirection(0.4)).toBe("increase");
    expect(changeDirection(-0.4)).toBe("decrease");
  });
});

describe("compareMyPeriods type scores (US 7.1.1 AC2, AC4, AC5)", () => {
  const scored = (type: MyTypeScore["type"], score: number): MyTypeScore => ({
    type,
    status: "scored",
    score,
  });
  const hidden = (type: MyTypeScore["type"]): MyTypeScore => ({ type, status: "hidden" });

  it("compares each evaluation type in display order", () => {
    const result = compareMyPeriods(period("first"), period("second"), null, {
      typeScores: {
        first: [scored("mentor", 3), scored("self", 4)],
        second: [scored("self", 3.5), scored("mentor", 3)],
      },
    });

    expect(result.types).toEqual([
      {
        type: "self",
        first: 4,
        second: 3.5,
        difference: -0.5,
        reason: null,
        firstStatus: "scored",
        secondStatus: "scored",
      },
      {
        type: "mentor",
        first: 3,
        second: 3,
        difference: 0,
        reason: null,
        firstStatus: "scored",
        secondStatus: "scored",
      },
    ]);
  });

  it("does not treat a missing type score as zero (AC4)", () => {
    const result = compareMyPeriods(period("first"), period("second"), null, {
      typeScores: { first: [scored("technical", 4)], second: [] },
    });

    expect(result.types).toEqual([
      {
        type: "technical",
        first: 4,
        second: null,
        difference: null,
        reason: COMPARISON_REASONS.noData,
        firstStatus: "scored",
        secondStatus: "no_evaluation",
      },
    ]);
  });

  it("hides a peer score with too few raters and works out no difference (AC5)", () => {
    const result = compareMyPeriods(period("first"), period("second"), null, {
      typeScores: { first: [scored("teammate", 4)], second: [hidden("teammate")] },
    });

    expect(result.types[0]).toMatchObject({
      type: "teammate",
      second: null,
      difference: null,
      reason: COMPARISON_REASONS.insufficientResponses,
      secondStatus: "insufficient_responses",
    });
  });

  it("leaves the type rows empty when the type scores could not be loaded", () => {
    expect(compareMyPeriods(period("first"), period("second")).types).toEqual([]);
  });
});

describe("compareMyPeriods modes (Kararlar 7)", () => {
  const overall = {
    first: { status: "scored", score: 3.2 } as const,
    second: { status: "scored", score: 3.6 } as const,
  };
  const peerHiddenInSecond = {
    first: [{ type: "teammate", status: "scored", score: 3 }] as MyTypeScore[],
    second: [{ type: "teammate", status: "hidden" }] as MyTypeScore[],
  };

  it("participant mode keeps the overall score as loaded (only the peer score is hidden)", () => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      typeScores: peerHiddenInSecond,
      mode: "participant",
    });

    expect(result.overall).toMatchObject({ first: 3.2, second: 3.6, difference: 0.4 });
    expect(result.types[0]).toMatchObject({ type: "teammate", difference: null });
  });

  it("mentor mode hides the overall score where peer is hidden and works out no difference", () => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      typeScores: peerHiddenInSecond,
      mode: "mentor",
    });

    expect(result.overall).toEqual({
      first: 3.2,
      second: null,
      difference: null,
      reason: COMPARISON_REASONS.insufficientResponses,
      firstStatus: "scored",
      secondStatus: "insufficient_responses",
    });
  });

  it("mentor mode shows the overall score when peer is not hidden", () => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      typeScores: { first: [], second: [] },
      mode: "mentor",
    });

    expect(result.overall).toMatchObject({ difference: 0.4, reason: null });
  });

  it("defaults to participant mode", () => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      typeScores: peerHiddenInSecond,
    });

    expect(result.overall).toMatchObject({ difference: 0.4 });
  });
});
describe("mentor comparison masking regressions (T7.1.1-02)", () => {
  const overall = {
    first: { status: "scored", score: 3.2 } as const,
    second: { status: "scored", score: 3.6 } as const,
  };

  it.each([
    ["typeScores omitted", {}],
    ["typeScores null", { typeScores: null }],
  ])("hides overall and its difference in mentor mode when %s", (_label, typeOptions) => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      ...typeOptions,
      mode: "mentor",
    });

    expect(result.overall).toMatchObject({
      first: null,
      second: null,
      difference: null,
      reason: COMPARISON_REASONS.insufficientResponses,
    });
  });

  it("keeps participant overall behavior when type scores are omitted or null", () => {
    for (const typeOptions of [{}, { typeScores: null }]) {
      const result = compareMyPeriods(period("first"), period("second"), overall, {
        ...typeOptions,
        mode: "participant",
      });
      expect(result.overall).toMatchObject({ first: 3.2, second: 3.6, difference: 0.4 });
    }
  });

  it("keeps mentor overall visible when there is no teammate type row", () => {
    const result = compareMyPeriods(period("first"), period("second"), overall, {
      typeScores: { first: [], second: [] },
      mode: "mentor",
    });

    expect(result.overall).toMatchObject({ first: 3.2, second: 3.6, difference: 0.4, reason: null });
  });

  it.each([null, 2])(
    "masks a mentor peer cell with raterCount %s and does not compute its difference",
    (raterCount) => {
      const first = period("first", [
        competency("competency-1", "Yetkinlik", [
          { ...relationCell("teammate", "scored", 4.7), raterCount },
        ]),
      ]);
      const second = period("second", [
        competency("competency-1", "Yetkinlik", [
          { ...relationCell("teammate", "scored", 3.2), raterCount: 3 },
        ]),
      ]);

      const result = compareMyPeriods(first, second, null, {
        typeScores: { first: [], second: [] },
        mode: "mentor",
      });
      const peerCell = comparisonCell(result, "teammate");

      expect(peerCell).toMatchObject({
        first: null,
        second: 3.2,
        difference: null,
        reason: COMPARISON_REASONS.insufficientResponses,
      });
      expect(describeChange(peerCell!)).toBe("Yeterli yanıt yok.");
    },
  );

  it("shows peer score and difference to a mentor when both periods have at least 3 raters", () => {
    const first = period("first", [
      competency("competency-1", "Yetkinlik", [
        { ...relationCell("teammate", "scored", 3.1), raterCount: 3 },
      ]),
    ]);
    const second = period("second", [
      competency("competency-1", "Yetkinlik", [
        { ...relationCell("teammate", "scored", 3.4), raterCount: 4 },
      ]),
    ]);

    const result = compareMyPeriods(first, second, null, {
      typeScores: { first: [], second: [] },
      mode: "mentor",
    });

    expect(comparisonCell(result, "teammate")).toMatchObject({
      first: 3.1,
      second: 3.4,
      difference: 0.3,
      reason: null,
    });
  });

  it.each([null, 2])(
    "preserves participant peer behavior when raterCount is %s",
    (raterCount) => {
      const first = period("first", [
        competency("competency-1", "Yetkinlik", [
          { ...relationCell("teammate", "scored", 4.7), raterCount },
        ]),
      ]);
      const second = period("second", [
        competency("competency-1", "Yetkinlik", [
          { ...relationCell("teammate", "scored", 3.2), raterCount: 3 },
        ]),
      ]);

      expect(comparisonCell(compareMyPeriods(first, second), "teammate")).toMatchObject({
        first: 4.7,
        second: 3.2,
        difference: -1.5,
        reason: null,
      });
    },
  );

  it("never exposes a masked peer score in first, second, or difference", () => {
    const secretScore = 4.7;
    const first = period("first", [
      competency("competency-1", "Yetkinlik", [
        { ...relationCell("teammate", "scored", secretScore), raterCount: 2 },
      ]),
    ]);
    const second = period("second", [
      competency("competency-1", "Yetkinlik", [
        { ...relationCell("teammate", "scored", 3.2), raterCount: 3 },
      ]),
    ]);

    const peerCell = comparisonCell(
      compareMyPeriods(first, second, null, {
        typeScores: { first: [], second: [] },
        mode: "mentor",
      }),
      "teammate",
    )!;

    expect([peerCell.first, peerCell.second, peerCell.difference]).not.toContain(secretScore);
    expect(peerCell).toMatchObject({
      first: null,
      second: 3.2,
      difference: null,
    });
  });

  it.each([
    [0.4, null, "+0,4 Artış"],
    [-0.3, null, "−0,3 Azalış"],
    [0, null, "0,0 Değişmedi"],
    [-0, null, "0,0 Değişmedi"],
    [null, COMPARISON_REASONS.insufficientResponses, "Yeterli yanıt yok."],
    [null, null, "—"],
  ] as const)("describes difference %s and reason %s consistently", (difference, reason, expected) => {
    expect(describeChange({ difference, reason })).toBe(expected);
  });
});
