import { describe, expect, it } from "vitest";

import { RELATIONS } from "./calculate-results";
import {
  buildMyOverallScore,
  buildMyQuestionDetails,
  buildMyTypeScores,
  type MyQuestionScoreRpcRow,
  type MyScoreRpcRow,
} from "./my-period-scores";

function scoreRow(overrides: Partial<MyScoreRpcRow> = {}): MyScoreRpcRow {
  return {
    evaluation_type: null,
    score: 3.8,
    hidden: false,
    ...overrides,
  } as MyScoreRpcRow;
}

function questionRow(overrides: Partial<MyQuestionScoreRpcRow> = {}): MyQuestionScoreRpcRow {
  return {
    competency_id: "competency-1",
    period_question_id: "question-1",
    position: 1,
    question_text: "Soru metni",
    rater_type: "self",
    avg_score: 4.2,
    hidden: false,
    ...overrides,
  } as MyQuestionScoreRpcRow;
}

describe("buildMyOverallScore", () => {
  it("uses the empty evaluation_type row as the overall score", () => {
    expect(
      buildMyOverallScore([
        scoreRow({ evaluation_type: "self", score: 2.1 }),
        scoreRow(),
      ]),
    ).toEqual({ status: "scored", score: 3.8 });
  });

  it.each([[], null, undefined])("does not invent a zero when rows are absent (%s)", (rows) => {
    expect(buildMyOverallScore(rows)).toEqual({ status: "not_computed" });
  });

  it.each([null, Number.NaN])("does not score an invalid overall value (%s)", (score) => {
    expect(buildMyOverallScore([{ ...scoreRow(), score } as MyScoreRpcRow])).toEqual({
      status: "not_computed",
    });
  });

  // PO, 22 Aralık 2026: değerlendirici sayısı şartı yok. Eski satırda hidden = true olsa da puanı
  // varsa gösterilir; "hidden" yalnız veritabanı puanı boş ve gizli döndürdüğünde kalır.
  it("shows an old overall row marked hidden when it carries a score", () => {
    expect(buildMyOverallScore([scoreRow({ hidden: true })])).toEqual({ status: "scored", score: 3.8 });
  });

  it("keeps hidden only for a hidden overall row without a score, and never invents zero", () => {
    expect(
      buildMyOverallScore([scoreRow({ score: null, hidden: true } as unknown as Partial<MyScoreRpcRow>)]),
    ).toEqual({ status: "hidden" });
  });

  it("no longer hides the overall score when the teammate row is marked hidden", () => {
    expect(
      buildMyOverallScore([
        scoreRow({ score: 4.7 }),
        scoreRow({ evaluation_type: "teammate", score: 2.3, hidden: true }),
      ]),
    ).toEqual({ status: "scored", score: 4.7 });
  });

  it("ignores type-specific score rows when choosing the overall score", () => {
    expect(
      buildMyOverallScore([
        scoreRow({ evaluation_type: "self", score: 1 }),
        scoreRow({ evaluation_type: "mentor", score: 5 }),
      ]),
    ).toEqual({ status: "not_computed" });
    expect(
      buildMyOverallScore([
        scoreRow({ evaluation_type: "self", score: 1 }),
        scoreRow({ score: 3.8 }),
      ]),
    ).toEqual({ status: "scored", score: 3.8 });
  });
});

describe("buildMyTypeScores", () => {
  it("orders present evaluation types in the defined order", () => {
    const scores = buildMyTypeScores([
      scoreRow({ evaluation_type: "end_inventory", score: 4 }),
      scoreRow({ evaluation_type: "technical", score: 3 }),
      scoreRow({ evaluation_type: "mentor", score: 2 }),
      scoreRow({ evaluation_type: "baseline_inventory", score: 1 }),
      scoreRow({ evaluation_type: "teammate", score: 5 }),
      scoreRow({ evaluation_type: "self", score: 3.5 }),
    ]);

    expect(scores.map(({ type }) => type)).toEqual([
      "self",
      "teammate",
      "mentor",
      "technical",
      "baseline_inventory",
      "end_inventory",
    ]);
  });

  it("omits missing, unknown, and empty evaluation types", () => {
    const scores = buildMyTypeScores([
      scoreRow({ evaluation_type: "self", score: 4 }),
      scoreRow(
        { evaluation_type: "unknown", score: 3 } as unknown as Partial<MyScoreRpcRow>,
      ),
      scoreRow({ evaluation_type: null, score: 5 } as unknown as Partial<MyScoreRpcRow>),
    ]);

    expect(scores).toEqual([{ type: "self", status: "scored", score: 4 }]);
  });

  it("shows an old teammate row marked hidden when it carries a score", () => {
    expect(buildMyTypeScores([scoreRow({ evaluation_type: "teammate", score: 4.8, hidden: true })])).toEqual([
      { type: "teammate", status: "scored", score: 4.8 },
    ]);
  });

  it("shows hidden only for a hidden row without a score, never with a number", () => {
    const [score] = buildMyTypeScores([
      scoreRow({ evaluation_type: "teammate", score: null, hidden: true } as unknown as Partial<MyScoreRpcRow>),
    ]);

    expect(score).toEqual({ type: "teammate", status: "hidden" });
    expect(score).not.toHaveProperty("score");
  });

  it("lets a scored row win over a hidden duplicate, in either order", () => {
    const hiddenEmpty = scoreRow({ evaluation_type: "teammate", score: null, hidden: true } as unknown as Partial<MyScoreRpcRow>);
    const scored = scoreRow({ evaluation_type: "teammate", score: 4.2, hidden: false });

    expect(buildMyTypeScores([hiddenEmpty, scored])).toEqual([{ type: "teammate", status: "scored", score: 4.2 }]);
    expect(buildMyTypeScores([scored, hiddenEmpty])).toEqual([{ type: "teammate", status: "scored", score: 4.2 }]);
  });

  it("no longer hides teammate when the overall row is hidden", () => {
    expect(
      buildMyTypeScores([
        scoreRow(
          { evaluation_type: null, score: null, hidden: true } as unknown as Partial<MyScoreRpcRow>,
        ),
        scoreRow({ evaluation_type: "teammate", score: 4.2, hidden: false }),
      ]),
    ).toEqual([{ type: "teammate", status: "scored", score: 4.2 }]);
  });

  it.each([null, Number.NaN])("omits a type whose score is invalid (%s)", (score) => {
    expect(
      buildMyTypeScores([
        scoreRow(
          { evaluation_type: "technical", score } as unknown as Partial<MyScoreRpcRow>,
        ),
      ]),
    ).toEqual([]);
  });
});

describe("buildMyQuestionDetails", () => {
  it("groups by competency, sorts questions by position, and orders all relation cells", () => {
    const details = buildMyQuestionDetails([
      questionRow({ period_question_id: "q-later", position: 20, rater_type: "self" }),
      questionRow({ period_question_id: "q-earlier", position: 10, rater_type: "mentor" }),
      questionRow({ competency_id: "competency-2", period_question_id: "q-other" }),
    ]);

    expect(details.map(({ competencyId }) => competencyId)).toEqual([
      "competency-1",
      "competency-2",
    ]);
    expect(details[0]?.questions.map(({ questionId }) => questionId)).toEqual([
      "q-earlier",
      "q-later",
    ]);
    for (const competency of details) {
      for (const question of competency.questions) {
        expect(question.cells.map(({ relation }) => relation)).toEqual(RELATIONS);
      }
    }
    expect(details[0]?.questions[0]?.cells.find((cell) => cell.relation === "mentor")).toEqual({
      relation: "mentor",
      status: "scored",
      score: 4.2,
    });
  });

  it("shows an old peer cell marked hidden when it carries a score", () => {
    const [detail] = buildMyQuestionDetails([
      questionRow({ rater_type: "teammate", hidden: true, avg_score: 4.9 }),
    ]);

    expect(detail?.questions[0]?.cells.find((cell) => cell.relation === "teammate")).toEqual({
      relation: "teammate",
      status: "scored",
      score: 4.9,
    });
  });

  it("keeps a hidden cell without a score hidden and never gives it a number", () => {
    const [detail] = buildMyQuestionDetails([
      questionRow({ rater_type: "teammate", hidden: true, avg_score: null } as unknown as Partial<MyQuestionScoreRpcRow>),
    ]);

    const peerCell = detail?.questions[0]?.cells.find((cell) => cell.relation === "teammate");
    expect(peerCell).toEqual({ relation: "teammate", status: "hidden" });
    expect(peerCell).not.toHaveProperty("score");
  });

  it("lets a scored row win over a hidden empty duplicate, in either order", () => {
    const hiddenEmpty = questionRow({ rater_type: "teammate", hidden: true, avg_score: null } as unknown as Partial<MyQuestionScoreRpcRow>);
    const scored = questionRow({ rater_type: "teammate", hidden: false, avg_score: 4.2 });

    for (const rows of [[hiddenEmpty, scored], [scored, hiddenEmpty]]) {
      const [detail] = buildMyQuestionDetails(rows);
      expect(detail?.questions[0]?.cells.find((cell) => cell.relation === "teammate")).toEqual({
        relation: "teammate",
        status: "scored",
        score: 4.2,
      });
    }
  });

  it("marks missing relation rows as no_evaluation", () => {
    const [detail] = buildMyQuestionDetails([questionRow({ rater_type: "self" })]);

    expect(detail?.questions[0]?.cells.find((cell) => cell.relation === "program_team")).toEqual({
      relation: "program_team",
      status: "no_evaluation",
    });
  });

  it("drops non-participant relation types and rows without competency or question ids", () => {
    const details = buildMyQuestionDetails([
      questionRow({ rater_type: "member_to_mentor" }),
      questionRow({ competency_id: "", rater_type: "self" }),
      questionRow({ period_question_id: "", rater_type: "self" }),
    ]);

    expect(details).toEqual([]);
  });

  it.each([null, undefined])("returns no details for nullish rows (%s)", (rows) => {
    expect(buildMyQuestionDetails(rows)).toEqual([]);
  });
});
