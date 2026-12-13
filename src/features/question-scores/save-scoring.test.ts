import { describe, expect, it, vi } from "vitest";

import { SCORING_RULE_MESSAGES } from "./rules";
import { saveScoring, type SaveScoringDeps, SCORING_MESSAGES } from "./save-scoring";
import { QUESTION_SCORE_MESSAGES } from "./schemas";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_PERIOD_ID = "22222222-2222-4222-8222-222222222222";
const QUESTION_ID = "33333333-3333-4333-8333-333333333333";
const OPTION_A = "0a7e0000-0000-4000-8000-000000000001";
const OPTION_B = "0a7e0000-0000-4000-8000-000000000002";
const OPTION_C = "0a7e0000-0000-4000-8000-000000000003";

const MC_INPUT = {
  questionType: "multiple_choice",
  weight: "2",
  options: [
    { optionId: OPTION_A, score: "5" },
    { optionId: OPTION_B, score: "" },
  ],
};

function makeDeps(overrides: Partial<SaveScoringDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditScoring: vi.fn(async () => true),
    getQuestion: vi.fn<SaveScoringDeps["getQuestion"]>(async () => ({
      periodId: PERIOD_ID,
      questionType: "multiple_choice",
      periodStatus: "draft",
      optionIds: [OPTION_A, OPTION_B],
    })),
    saveOptionScores: vi.fn<SaveScoringDeps["saveOptionScores"]>(async () => {}),
    saveWeight: vi.fn<SaveScoringDeps["saveWeight"]>(async () => {}),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("saveScoring: multiple choice (AC2, AC6)", () => {
  it("saves option scores, a missing one as null, and the weight", async () => {
    const deps = makeDeps();
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.saveOptionScores).toHaveBeenCalledWith(QUESTION_ID, [
      { id: OPTION_A, score: 5 },
      { id: OPTION_B, score: null },
    ]);
    expect(deps.saveWeight).toHaveBeenCalledWith(QUESTION_ID, 2);
  });

  it("refuses when an option was added since the page loaded", async () => {
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        periodId: PERIOD_ID,
        questionType: "multiple_choice" as const,
        periodStatus: "draft",
        optionIds: [OPTION_A, OPTION_B, OPTION_C],
      })),
    });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.optionsStale,
    });
    expect(deps.saveOptionScores).not.toHaveBeenCalled();
    expect(deps.saveWeight).not.toHaveBeenCalled();
  });

  it("refuses an option that is not one of the question's options", async () => {
    const deps = makeDeps();
    const input = {
      ...MC_INPUT,
      options: [
        { optionId: OPTION_A, score: 5 },
        { optionId: OPTION_C, score: 4 },
      ],
    };
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, input, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.optionsStale,
    });
  });
});

describe("saveScoring: scale (AC1, AC6)", () => {
  it("saves only the weight; scale scores stay 1–5", async () => {
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        periodId: PERIOD_ID,
        questionType: "scale" as const,
        periodStatus: "draft",
        optionIds: [OPTION_A],
      })),
    });
    const result = await saveScoring(PERIOD_ID, QUESTION_ID, { questionType: "scale", weight: "" }, deps);
    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.saveOptionScores).not.toHaveBeenCalled();
    // No weight means equal weight (AC6).
    expect(deps.saveWeight).toHaveBeenCalledWith(QUESTION_ID, 1);
  });
});

describe("saveScoring: checks", () => {
  it("refuses without a session, before anything else", async () => {
    const deps = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.notSignedIn,
    });
    expect(deps.canEditScoring).not.toHaveBeenCalled();
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("refuses without permission, before reading the question", async () => {
    const deps = makeDeps({ canEditScoring: vi.fn(async () => false) });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.forbidden,
    });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it.each([
    ["abc", QUESTION_ID, SCORING_MESSAGES.periodNotFound],
    [PERIOD_ID, "abc", SCORING_MESSAGES.questionNotFound],
  ])("treats invalid ids (%j, %j) as not found", async (periodId, questionId, message) => {
    const deps = makeDeps();
    expect(await saveScoring(periodId, questionId, MC_INPUT, deps)).toEqual({ ok: false, message });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("returns field errors for an invalid form", async () => {
    const deps = makeDeps();
    const result = await saveScoring(
      PERIOD_ID,
      QUESTION_ID,
      { ...MC_INPUT, weight: 0, options: [{ optionId: OPTION_A, score: 7 }] },
      deps,
    );
    expect(result).toEqual({
      ok: false,
      message: SCORING_MESSAGES.invalidForm,
      fieldErrors: {
        weight: [QUESTION_SCORE_MESSAGES.weightPositive],
        options: [QUESTION_SCORE_MESSAGES.scoreRange],
      },
    });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("refuses an open ended question (AC3)", async () => {
    const deps = makeDeps();
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, { questionType: "open_ended" }, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.notScored,
    });
    expect(deps.getQuestion).not.toHaveBeenCalled();
  });

  it("refuses a question that does not exist", async () => {
    const deps = makeDeps({ getQuestion: vi.fn(async () => null) });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.questionNotFound,
    });
  });

  it("refuses a question of another period", async () => {
    const deps = makeDeps();
    expect(await saveScoring(OTHER_PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.questionNotFound,
    });
    expect(deps.saveWeight).not.toHaveBeenCalled();
  });

  it("refuses when the question type changed", async () => {
    const deps = makeDeps();
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, { questionType: "scale", weight: 1 }, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.typeChanged,
    });
  });

  it.each(["active", "closed"])("refuses changes in a %s period (AC5)", async (periodStatus) => {
    const deps = makeDeps({
      getQuestion: vi.fn(async () => ({
        periodId: PERIOD_ID,
        questionType: "multiple_choice" as const,
        periodStatus,
        optionIds: [OPTION_A, OPTION_B],
      })),
    });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_RULE_MESSAGES.notDraft,
    });
    expect(deps.saveOptionScores).not.toHaveBeenCalled();
    expect(deps.saveWeight).not.toHaveBeenCalled();
  });

  it("logs a database error and shows a general message", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ saveWeight: vi.fn(async () => Promise.reject(error)) });
    expect(await saveScoring(PERIOD_ID, QUESTION_ID, MC_INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
