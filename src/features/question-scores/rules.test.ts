import { describe, expect, it } from "vitest";

import {
  checkScoringEditable,
  checkScoresComplete,
  findQuestionsMissingScores,
  MISSING_SCORES_MESSAGE,
  type QuestionScoreState,
  SCORING_RULE_MESSAGES,
} from "./rules";

describe("checkScoringEditable (AC5, AC6)", () => {
  it("allows changes in a draft period", () => {
    expect(checkScoringEditable("draft")).toEqual({ ok: true });
  });

  it.each(["active", "closed", ""])("blocks changes when the status is %j", (status) => {
    expect(checkScoringEditable(status)).toEqual({
      ok: false,
      message: SCORING_RULE_MESSAGES.notDraft,
    });
  });
});

const scored = (...scores: (number | null)[]) => scores.map((score) => ({ score }));

describe("findQuestionsMissingScores (AC2)", () => {
  it("finds nothing when every option has a score", () => {
    const questions: QuestionScoreState[] = [
      { id: "q1", questionType: "scale", options: scored(1, 2, 3, 4, 5) },
      { id: "q2", questionType: "multiple_choice", options: scored(5, 3, 1) },
    ];
    expect(findQuestionsMissingScores(questions)).toEqual([]);
  });

  it("finds a multiple choice question with one option missing a score", () => {
    const questions: QuestionScoreState[] = [
      { id: "q1", questionType: "multiple_choice", options: scored(5, null, 1) },
      { id: "q2", questionType: "multiple_choice", options: scored(5, 4) },
    ];
    expect(findQuestionsMissingScores(questions)).toEqual(["q1"]);
  });

  it("finds a scored question that has no options", () => {
    expect(
      findQuestionsMissingScores([{ id: "q1", questionType: "scale", options: [] }]),
    ).toEqual(["q1"]);
  });

  it("never reports open ended questions (AC3)", () => {
    expect(
      findQuestionsMissingScores([{ id: "q1", questionType: "open_ended", options: [] }]),
    ).toEqual([]);
  });

  it("keeps the order of the questions", () => {
    const questions: QuestionScoreState[] = [
      { id: "q3", questionType: "multiple_choice", options: scored(null) },
      { id: "q1", questionType: "scale", options: [] },
    ];
    expect(findQuestionsMissingScores(questions)).toEqual(["q3", "q1"]);
  });
});

describe("checkScoresComplete (AC2)", () => {
  it("lets the period start when scores are complete", () => {
    expect(
      checkScoresComplete([{ id: "q1", questionType: "multiple_choice", options: scored(1, 5) }]),
    ).toEqual({ ok: true });
  });

  it("stops the period from starting and says which questions", () => {
    expect(
      checkScoresComplete([{ id: "q1", questionType: "multiple_choice", options: scored(1, null) }]),
    ).toEqual({ ok: false, message: MISSING_SCORES_MESSAGE, questionIds: ["q1"] });
  });

  it("an empty period has nothing missing", () => {
    expect(checkScoresComplete([])).toEqual({ ok: true });
  });
});
