import { describe, expect, it, vi } from "vitest";

import { editQuestion, type EditQuestionDeps } from "./edit-question";
import { MESSAGES } from "./messages";
import type { QuestionState } from "./update-options";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const QUESTION_ID = "5eed3000-0000-4000-8000-0000000000b1";
const COMPETENCY_ID = "5eed3000-0000-4000-8000-0000000000d1";
const YES = "5eed3000-0000-4000-8000-0000000000c1";
const NO = "5eed3000-0000-4000-8000-0000000000c2";
const NEW = "5eed3000-0000-4000-8000-0000000000c9";
const UNKNOWN = "5eed3000-0000-4000-8000-0000000000ff";

const multipleChoice: QuestionState = {
  questionType: "multiple_choice",
  periodStatus: "draft",
  optionIds: [YES, NO],
  maxPosition: 2,
};

const scaleIds = ["s1", "s2", "s3", "s4", "s5"];
const scale: QuestionState = {
  questionType: "scale",
  periodStatus: "draft",
  optionIds: scaleIds,
  maxPosition: 5,
};

function makeDeps(saved: QuestionState | null = multipleChoice, overrides: Partial<EditQuestionDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditQuestion: vi.fn(async () => true),
    getQuestion: vi.fn(async () => saved),
    isActiveCompetency: vi.fn(async () => true),
    updateQuestion: vi.fn(async () => true),
    deleteOptions: vi.fn(async () => undefined),
    saveOptions: vi.fn(async () => undefined),
    insertOptions: vi.fn(async () => undefined),
    newId: () => NEW,
    logError: vi.fn(),
    ...overrides,
  } satisfies EditQuestionDeps;
}

function input(overrides: Record<string, unknown> = {}) {
  return {
    body: "  Yeni   metin ",
    questionType: "multiple_choice",
    competencyId: COMPETENCY_ID,
    relations: ["self", "teammate"],
    options: [
      { optionId: NO, label: "Hayır" },
      { optionId: YES, label: "Evet" },
    ],
    ...overrides,
  };
}

describe("editQuestion (US 1.2.7 AC1)", () => {
  it("updates only the period's question columns, never bank_question_id", async () => {
    const deps = makeDeps();
    const result = await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps);

    expect(result).toEqual({ ok: true, data: { id: QUESTION_ID } });
    expect(deps.getQuestion).toHaveBeenCalledWith(PERIOD_ID, QUESTION_ID);
    expect(deps.updateQuestion).toHaveBeenCalledWith(QUESTION_ID, {
      body: "Yeni metin",
      competency_id: COMPETENCY_ID,
      question_type: "multiple_choice",
      rater_types: ["self", "teammate"],
    });
    const [, row] = vi.mocked(deps.updateQuestion).mock.calls[0];
    expect(row).not.toHaveProperty("bank_question_id");
  });

  it("keeps multiple choice options by id (score and routing stay)", async () => {
    const deps = makeDeps();
    await editQuestion(
      PERIOD_ID,
      QUESTION_ID,
      input({ options: [{ optionId: NO, label: "Hayır" }, { label: "Bazen" }] }),
      deps,
    );

    expect(deps.deleteOptions).toHaveBeenCalledWith(QUESTION_ID, [YES]);
    expect(deps.saveOptions).toHaveBeenLastCalledWith([
      { id: NO, period_question_id: QUESTION_ID, label: "Hayır", position: 1 },
      { id: NEW, period_question_id: QUESTION_ID, label: "Bazen", position: 2 },
    ]);
    expect(deps.insertOptions).not.toHaveBeenCalled();
  });

  it("applies the add rules: invalid input is not saved", async () => {
    const deps = makeDeps();
    const result = await editQuestion(
      PERIOD_ID,
      QUESTION_ID,
      input({ body: "   ", relations: [], options: [{ label: "Tek" }] }),
      deps,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe(MESSAGES.invalidForm);
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(
      expect.arrayContaining(["body", "relations", "options"]),
    );
    expect(deps.getQuestion).not.toHaveBeenCalled();
    expect(deps.updateQuestion).not.toHaveBeenCalled();
  });

  it("rejects a competency that is not in use", async () => {
    const deps = makeDeps(multipleChoice, { isActiveCompetency: vi.fn(async () => false) });
    const result = await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps);

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.invalidForm,
      fieldErrors: { competencyId: [MESSAGES.competencyNotFound] },
    });
    expect(deps.updateQuestion).not.toHaveBeenCalled();
  });

  it("refuses a stale option id before writing anything", async () => {
    const deps = makeDeps();
    const result = await editQuestion(
      PERIOD_ID,
      QUESTION_ID,
      input({ options: [{ optionId: UNKNOWN, label: "A" }, { label: "B" }] }),
      deps,
    );

    expect(result).toEqual({ ok: false, message: MESSAGES.optionsStale });
    expect(deps.updateQuestion).not.toHaveBeenCalled();
  });

  it("replaces the options when the type changes to scale", async () => {
    const deps = makeDeps();
    await editQuestion(PERIOD_ID, QUESTION_ID, input({ questionType: "scale" }), deps);

    expect(deps.deleteOptions).toHaveBeenCalledWith(QUESTION_ID, [YES, NO]);
    expect(deps.insertOptions).toHaveBeenCalledWith(
      [1, 2, 3, 4, 5].map((score) => ({
        period_question_id: QUESTION_ID,
        label: String(score),
        score,
        position: score,
      })),
    );
  });

  it("adds the typed options when a scale question becomes multiple choice", async () => {
    const deps = makeDeps(scale);
    await editQuestion(
      PERIOD_ID,
      QUESTION_ID,
      input({ options: [{ label: "Evet" }, { label: "Hayır" }] }),
      deps,
    );

    expect(deps.deleteOptions).toHaveBeenCalledWith(QUESTION_ID, scaleIds);
    expect(deps.insertOptions).toHaveBeenCalledWith([
      { period_question_id: QUESTION_ID, label: "Evet", position: 1 },
      { period_question_id: QUESTION_ID, label: "Hayır", position: 2 },
    ]);
    expect(deps.saveOptions).not.toHaveBeenCalled();
  });

  it("removes options when the type changes to open ended", async () => {
    const deps = makeDeps();
    await editQuestion(PERIOD_ID, QUESTION_ID, input({ questionType: "open_ended" }), deps);

    expect(deps.deleteOptions).toHaveBeenCalledWith(QUESTION_ID, [YES, NO]);
    expect(deps.insertOptions).not.toHaveBeenCalled();
  });

  it("leaves a scale question's options alone when the type stays", async () => {
    const deps = makeDeps(scale);
    await editQuestion(PERIOD_ID, QUESTION_ID, input({ questionType: "scale" }), deps);

    expect(deps.deleteOptions).not.toHaveBeenCalled();
    expect(deps.insertOptions).not.toHaveBeenCalled();
    expect(deps.saveOptions).not.toHaveBeenCalled();
  });

  it("returns not found when no row was updated", async () => {
    const deps = makeDeps(multipleChoice, { updateQuestion: vi.fn(async () => false) });
    const result = await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.questionNotFound });
    expect(deps.saveOptions).not.toHaveBeenCalled();
  });

  it("shows a general message and logs when the database fails", async () => {
    const error = new Error("db down");
    const deps = makeDeps(multipleChoice, { updateQuestion: vi.fn(async () => Promise.reject(error)) });
    const result = await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.questionSaveFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});

describe("editQuestion (US 1.2.7 AC3)", () => {
  it.each(["active", "closed"] as const)("refuses a question of a %s period", async (periodStatus) => {
    const deps = makeDeps({ ...multipleChoice, periodStatus });
    const result = await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.periodNotDraft });
    expect(deps.updateQuestion).not.toHaveBeenCalled();
  });

  it("checks session and permission before anything else", async () => {
    const signedOut = makeDeps(multipleChoice, { getUserId: vi.fn(async () => null) });
    expect(await editQuestion(PERIOD_ID, QUESTION_ID, input(), signedOut)).toEqual({
      ok: false,
      message: MESSAGES.notSignedIn,
    });

    const noPermission = makeDeps(multipleChoice, { canEditQuestion: vi.fn(async () => false) });
    expect(await editQuestion(PERIOD_ID, QUESTION_ID, input(), noPermission)).toEqual({
      ok: false,
      message: MESSAGES.forbidden,
    });
    expect(noPermission.getQuestion).not.toHaveBeenCalled();
  });

  it("treats a question of another period, or bad ids, as not found", async () => {
    const deps = makeDeps(null);
    expect(await editQuestion(PERIOD_ID, QUESTION_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.questionNotFound,
    });
    expect(await editQuestion(PERIOD_ID, "x", input(), makeDeps())).toEqual({
      ok: false,
      message: MESSAGES.questionNotFound,
    });
    expect(await editQuestion("x", QUESTION_ID, input(), makeDeps())).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
  });
});
