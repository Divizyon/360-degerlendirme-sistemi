import { describe, expect, it } from "vitest";

import { RELATIONS } from "./calculate-results";
import {
  buildMyOverallScore,
  buildMyQuestionDetails,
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
