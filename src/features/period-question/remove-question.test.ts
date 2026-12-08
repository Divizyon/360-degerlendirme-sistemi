import { describe, expect, it, vi } from "vitest";

import { MESSAGES } from "./messages";
import { removeQuestion, type RemovableQuestion, type RemoveQuestionDeps } from "./remove-question";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const QUESTION_ID = "5eed3000-0000-4000-8000-0000000000b1";

function makeDeps(
  question: RemovableQuestion | null = { periodStatus: "draft" },
  overrides: Partial<RemoveQuestionDeps> = {},
) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canRemoveQuestion: vi.fn(async () => true),
    getQuestion: vi.fn(async () => question),
    clearRoutesTo: vi.fn(async () => undefined),
    deleteAllOptions: vi.fn(async () => undefined),
    deleteQuestion: vi.fn(async () => true),
    logError: vi.fn(),
    ...overrides,
  } satisfies RemoveQuestionDeps;
}

describe("removeQuestion (US 1.2.7 AC2)", () => {
  it("removes the question from a draft period", async () => {
    const order: string[] = [];
    const deps = makeDeps(
      { periodStatus: "draft" },
      {
        clearRoutesTo: vi.fn(async () => void order.push("routes")),
        deleteAllOptions: vi.fn(async () => void order.push("options")),
        deleteQuestion: vi.fn(async () => {
          order.push("question");
          return true;
        }),
      },
    );
    const result = await removeQuestion(PERIOD_ID, QUESTION_ID, deps);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.getQuestion).toHaveBeenCalledWith(PERIOD_ID, QUESTION_ID);
    expect(deps.clearRoutesTo).toHaveBeenCalledWith(PERIOD_ID, QUESTION_ID);
    expect(deps.deleteAllOptions).toHaveBeenCalledWith(QUESTION_ID);
    expect(deps.deleteQuestion).toHaveBeenCalledWith(QUESTION_ID);
    // Links and options first, so nothing points to a removed question.
    expect(order).toEqual(["routes", "options", "question"]);
  });

  it("returns not found when no row was deleted", async () => {
    const deps = makeDeps({ periodStatus: "draft" }, { deleteQuestion: vi.fn(async () => false) });
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, deps)).toEqual({
      ok: false,
      message: MESSAGES.questionNotFound,
    });
  });

  it("shows a general message and logs when the database fails", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ periodStatus: "draft" }, { deleteAllOptions: vi.fn(async () => Promise.reject(error)) });
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, deps)).toEqual({
      ok: false,
      message: MESSAGES.removeFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
    expect(deps.deleteQuestion).not.toHaveBeenCalled();
  });
});

describe("removeQuestion (US 1.2.7 AC3)", () => {
  it.each(["active", "closed"] as const)("refuses a question of a %s period", async (periodStatus) => {
    const deps = makeDeps({ periodStatus });
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, deps)).toEqual({
      ok: false,
      message: MESSAGES.periodNotDraft,
    });
    expect(deps.clearRoutesTo).not.toHaveBeenCalled();
    expect(deps.deleteAllOptions).not.toHaveBeenCalled();
    expect(deps.deleteQuestion).not.toHaveBeenCalled();
  });

  it("checks session and permission before anything else", async () => {
    const signedOut = makeDeps(undefined, { getUserId: vi.fn(async () => null) });
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, signedOut)).toEqual({
      ok: false,
      message: MESSAGES.notSignedIn,
    });

    const noPermission = makeDeps(undefined, { canRemoveQuestion: vi.fn(async () => false) });
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, noPermission)).toEqual({
      ok: false,
      message: MESSAGES.forbidden,
    });
    expect(noPermission.getQuestion).not.toHaveBeenCalled();
  });

  it("treats a question of another period, or bad ids, as not found", async () => {
    expect(await removeQuestion(PERIOD_ID, QUESTION_ID, makeDeps(null))).toEqual({
      ok: false,
      message: MESSAGES.questionNotFound,
    });
    expect(await removeQuestion(PERIOD_ID, "x", makeDeps())).toEqual({
      ok: false,
      message: MESSAGES.questionNotFound,
    });
    expect(await removeQuestion("x", QUESTION_ID, makeDeps())).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
  });
});
