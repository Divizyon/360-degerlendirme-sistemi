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

  it("hides an explicitly hidden overall row", () => {
    expect(buildMyOverallScore([scoreRow({ hidden: true })])).toEqual({ status: "hidden" });
  });

  it("hides the overall score when the teammate score is hidden", () => {
    expect(
      buildMyOverallScore([
        scoreRow({ score: 4.7 }),
        scoreRow({ evaluation_type: "teammate", score: 2.3, hidden: true }),
      ]),
    ).toEqual({ status: "hidden" });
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

  it("does not include a hidden score value", () => {
    const [score] = buildMyTypeScores([
      scoreRow({ evaluation_type: "teammate", score: 4.8, hidden: true }),
    ]);

    expect(score).toEqual({ type: "teammate", status: "hidden" });
    expect(score).not.toHaveProperty("score");
  });

  it("keeps a type hidden when a scored duplicate row follows", () => {
    expect(
      buildMyTypeScores([
        scoreRow({ evaluation_type: "teammate", score: 4.8, hidden: true }),
        scoreRow({ evaluation_type: "teammate", score: 4.2, hidden: false }),
      ]),
    ).toEqual([{ type: "teammate", status: "hidden" }]);
  });

  it("keeps teammate hidden when the overall score is hidden", () => {
    expect(
      buildMyTypeScores([
        scoreRow(
          { evaluation_type: null, score: null, hidden: true } as unknown as Partial<MyScoreRpcRow>,
        ),
        scoreRow({ evaluation_type: "teammate", score: 4.2, hidden: false }),
      ]),
    ).toEqual([{ type: "teammate", status: "hidden" }]);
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

  it("keeps hidden cells hidden and never carries their score", () => {
    const [detail] = buildMyQuestionDetails([
      questionRow({ rater_type: "teammate", hidden: true, avg_score: 4.9 }),
    ]);

    const peerCell = detail?.questions[0]?.cells.find((cell) => cell.relation === "teammate");
    expect(peerCell).toEqual({ relation: "teammate", status: "hidden" });
    expect(peerCell).not.toHaveProperty("score");
  });

  it("keeps a hidden cell when a scored duplicate row follows it", () => {
    const [detail] = buildMyQuestionDetails([
      questionRow({ rater_type: "teammate", hidden: true, avg_score: 4.9 }),
      questionRow({ rater_type: "teammate", hidden: false, avg_score: 4.2 }),
    ]);

    expect(detail?.questions[0]?.cells.find((cell) => cell.relation === "teammate")).toEqual({
      relation: "teammate",
      status: "hidden",
    });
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
