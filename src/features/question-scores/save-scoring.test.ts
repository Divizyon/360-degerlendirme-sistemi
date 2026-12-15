import { describe, expect, it, vi } from "vitest";

import { SCORING_RULE_MESSAGES } from "./rules";
import { type SavedScoring, saveScoring, type SaveScoringDeps, SCORING_MESSAGES } from "./save-scoring";
import { QUESTION_SCORE_MESSAGES } from "./schemas";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const CHOICE_ID = "33333333-3333-4333-8333-333333333333";
const SCALE_ID = "44444444-4444-4444-8444-444444444444";
const OPTION_A = "0a7e0000-0000-4000-8000-000000000001";
const OPTION_B = "0a7e0000-0000-4000-8000-000000000002";
const OPTION_C = "0a7e0000-0000-4000-8000-000000000003";

const CHOICE = {
  questionId: CHOICE_ID,
  questionType: "multiple_choice",
  weight: "2",
  options: [
    { optionId: OPTION_A, score: "5" },
    { optionId: OPTION_B, score: "" },
  ],
};
const SCALE = { questionId: SCALE_ID, questionType: "scale", weight: "1,5", options: [] };
const INPUT = { questions: [CHOICE, SCALE] };

const SAVED: SavedScoring = {
  periodStatus: "draft",
  questions: [
    {
      id: CHOICE_ID,
      questionType: "multiple_choice",
      weight: 1,
      options: [
        { id: OPTION_A, score: null },
        { id: OPTION_B, score: 3 },
      ],
    },
    { id: SCALE_ID, questionType: "scale", weight: 1, options: [{ id: OPTION_C, score: 1 }] },
  ],
};

function makeDeps(overrides: Partial<SaveScoringDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditScoring: vi.fn(async () => true),
    getScoring: vi.fn<SaveScoringDeps["getScoring"]>(async () => SAVED),
    saveOptionScores: vi.fn<SaveScoringDeps["saveOptionScores"]>(async () => {}),
    saveWeights: vi.fn<SaveScoringDeps["saveWeights"]>(async () => {}),
    logError: vi.fn(),
    ...overrides,
  };
}

function expectNothingSaved(deps: ReturnType<typeof makeDeps>) {
  expect(deps.saveOptionScores).not.toHaveBeenCalled();
  expect(deps.saveWeights).not.toHaveBeenCalled();
}

describe("saveScoring", () => {
  it("saves every question together; a missing score is null, scale questions save only the weight", async () => {
    const deps = makeDeps();
    expect(await saveScoring(PERIOD_ID, INPUT, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.getScoring).toHaveBeenCalledWith(PERIOD_ID);
    expect(deps.saveOptionScores).toHaveBeenCalledExactlyOnceWith([
      { id: OPTION_A, score: 5 },
      { id: OPTION_B, score: null },
    ]);
    expect(deps.saveWeights).toHaveBeenCalledExactlyOnceWith([
      { id: CHOICE_ID, weight: 2 },
      { id: SCALE_ID, weight: 1.5 },
    ]);
  });

  it("writes only what changed; an empty weight means 1 (AC6)", async () => {
    const deps = makeDeps();
    const unchanged = {
      ...CHOICE,
      weight: "",
      options: [
        { optionId: OPTION_A, score: "" },
        { optionId: OPTION_B, score: "3" },
      ],
    };
    expect(await saveScoring(PERIOD_ID, { questions: [unchanged, SCALE] }, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.saveOptionScores).not.toHaveBeenCalled();
    expect(deps.saveWeights).toHaveBeenCalledWith([{ id: SCALE_ID, weight: 1.5 }]);
  });

  it("saves nothing when one question is invalid and says which one (CU-z8r3fecdux AC4)", async () => {
    const deps = makeDeps();
    const input = { questions: [CHOICE, { ...SCALE, weight: "0" }] };
    expect(await saveScoring(PERIOD_ID, input, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.invalidForm,
      fieldErrors: { [SCALE_ID]: [QUESTION_SCORE_MESSAGES.weightPositive] },
    });
    expect(deps.getScoring).not.toHaveBeenCalled();
    expectNothingSaved(deps);
  });

  it.each([
    [
      "an option was added since the page loaded",
      { ...SAVED.questions[0], options: [...SAVED.questions[0].options, { id: OPTION_C, score: null }] },
      SCORING_MESSAGES.optionsStale,
    ],
    [
      "an option was replaced",
      { ...SAVED.questions[0], options: [SAVED.questions[0].options[0], { id: OPTION_C, score: null }] },
      SCORING_MESSAGES.optionsStale,
    ],
    ["the type changed", { ...SAVED.questions[0], questionType: "scale" as const }, SCORING_MESSAGES.typeChanged],
    ["the question is not in this period", null, SCORING_MESSAGES.questionNotFound],
  ])("saves nothing when %s", async (_, choice, message) => {
    const questions = choice === null ? [SAVED.questions[1]] : [choice, SAVED.questions[1]];
    const deps = makeDeps({ getScoring: vi.fn(async () => ({ ...SAVED, questions })) });
    expect(await saveScoring(PERIOD_ID, INPUT, deps)).toEqual({
      ok: false,
      message: SCORING_MESSAGES.stale,
      fieldErrors: { [CHOICE_ID]: [message] },
    });
    expectNothingSaved(deps);
  });

  it("refuses an open ended question (AC3)", async () => {
    const deps = makeDeps();
    const input = { questions: [{ questionId: SCALE_ID, questionType: "open_ended" }] };
    expect(await saveScoring(PERIOD_ID, input, deps)).toMatchObject({
      ok: false,
      fieldErrors: { [SCALE_ID]: [SCORING_MESSAGES.notScored] },
    });
    expectNothingSaved(deps);
  });

  it.each(["active", "closed"])("refuses changes in a %s period (AC5)", async (periodStatus) => {
    const deps = makeDeps({ getScoring: vi.fn(async () => ({ ...SAVED, periodStatus })) });
    expect(await saveScoring(PERIOD_ID, INPUT, deps)).toEqual({ ok: false, message: SCORING_RULE_MESSAGES.notDraft });
    expectNothingSaved(deps);
  });

  it("checks the session, then the permission, before reading anything", async () => {
    const signedOut = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await saveScoring(PERIOD_ID, INPUT, signedOut)).toEqual({ ok: false, message: SCORING_MESSAGES.notSignedIn });
    expect(signedOut.canEditScoring).not.toHaveBeenCalled();

    const forbidden = makeDeps({ canEditScoring: vi.fn(async () => false) });
    expect(await saveScoring(PERIOD_ID, INPUT, forbidden)).toEqual({ ok: false, message: SCORING_MESSAGES.forbidden });
    expect(forbidden.getScoring).not.toHaveBeenCalled();
  });

  it("treats an invalid or unknown period as not found", async () => {
    const notFound = { ok: false, message: SCORING_MESSAGES.periodNotFound };
    expect(await saveScoring("abc", INPUT, makeDeps())).toEqual(notFound);
    expect(await saveScoring(PERIOD_ID, INPUT, makeDeps({ getScoring: vi.fn(async () => null) }))).toEqual(notFound);
  });

  it.each([null, {}, { questions: [] }, { questions: "x" }])("refuses a malformed input: %j", async (input) => {
    const deps = makeDeps();
    expect(await saveScoring(PERIOD_ID, input, deps)).toMatchObject({ ok: false, message: SCORING_MESSAGES.invalidForm });
    expectNothingSaved(deps);
  });

  it("logs a database error and shows a general message", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ saveWeights: vi.fn(async () => Promise.reject(error)) });
    expect(await saveScoring(PERIOD_ID, INPUT, deps)).toEqual({ ok: false, message: SCORING_MESSAGES.saveFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
