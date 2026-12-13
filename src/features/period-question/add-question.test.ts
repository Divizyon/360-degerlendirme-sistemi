import { describe, expect, it, vi } from "vitest";

import { addQuestion, type AddQuestionDeps } from "./add-question";
import { MESSAGES } from "./messages";
import type { QuestionFormInput } from "./schemas";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const COMPETENCY_ID = "5eed3000-0000-4000-8000-000000000001";
const NEW_ID = "5eed3000-0000-4000-8000-0000000000f1";

function makeDeps(overrides: Partial<AddQuestionDeps> = {}) {
  const deps = {
    getUserId: vi.fn(async () => "user-1"),
    canAddQuestion: vi.fn(async () => true),
    getPeriod: vi.fn(async () => ({ status: "draft" as const })),
    isActiveCompetency: vi.fn(async () => true),
    getMaxPosition: vi.fn(async () => 3),
    insertQuestion: vi.fn(async () => undefined),
    insertOptions: vi.fn(async () => undefined),
    deleteQuestion: vi.fn(async () => undefined),
    newId: () => NEW_ID,
    logError: vi.fn(),
    ...overrides,
  } satisfies AddQuestionDeps;
  return deps;
}

function input(overrides: Partial<QuestionFormInput> = {}): QuestionFormInput {
  return {
    body: "Geri bildirime açıktır.",
    questionType: "scale",
    competencyId: COMPETENCY_ID,
    relations: ["self", "mentor"],
    options: [],
    ...overrides,
  };
}

const multipleChoice = input({
  questionType: "multiple_choice",
  options: [{ label: "Her zaman" }, { label: "Bazen" }, { label: "Hiçbir zaman" }],
});

describe("addQuestion", () => {
  it("saves a scale question at the end of the list", async () => {
    const deps = makeDeps();
    const result = await addQuestion(PERIOD_ID, input(), deps);

    expect(result).toEqual({ ok: true, data: { id: NEW_ID } });
    expect(deps.insertQuestion).toHaveBeenCalledWith({
      id: NEW_ID,
      period_id: PERIOD_ID,
      competency_id: COMPETENCY_ID,
      body: "Geri bildirime açıktır.",
      question_type: "scale",
      position: 4,
      rater_types: ["self", "mentor"],
    });
  });

  it("saves 1–5 options with their scores for a scale question", async () => {
    const deps = makeDeps();
    await addQuestion(PERIOD_ID, input(), deps);
    expect(deps.insertOptions).toHaveBeenCalledWith(
      [1, 2, 3, 4, 5].map((score) => ({
        period_question_id: NEW_ID,
        label: String(score),
        score,
        position: score,
      })),
    );
  });

  it("never stores \"Değerlendiremiyorum\" as an option (AC3)", async () => {
    const insertOptions = vi.fn<AddQuestionDeps["insertOptions"]>(async () => undefined);
    const deps = makeDeps({ insertOptions });
    await addQuestion(PERIOD_ID, input(), deps);
    await addQuestion(PERIOD_ID, multipleChoice, deps);
    const labels = insertOptions.mock.calls.flatMap(([rows]) => rows.map((row) => row.label));
    expect(labels).toHaveLength(8);
    expect(labels).not.toContain("Değerlendiremiyorum");
  });

  it("saves no options for an open ended question", async () => {
    const deps = makeDeps();
    await addQuestion(PERIOD_ID, input({ questionType: "open_ended" }), deps);
    expect(deps.insertOptions).not.toHaveBeenCalled();
  });

  it("accepts the raw form values but not the schema's cleaned output", async () => {
    // The form must send getValues(): the cleaned output has options as plain
    // text, which the server schema does not take.
    const ok = await addQuestion(PERIOD_ID, multipleChoice, makeDeps());
    expect(ok.ok).toBe(true);
    const cleaned = { ...multipleChoice, options: ["Her zaman", "Bazen", "Hiçbir zaman"] };
    expect(await addQuestion(PERIOD_ID, cleaned, makeDeps())).toMatchObject({
      ok: false,
      message: MESSAGES.invalidForm,
    });
  });

  it("starts at position 1 in an empty period", async () => {
    const deps = makeDeps({ getMaxPosition: vi.fn(async () => null) });
    await addQuestion(PERIOD_ID, input(), deps);
    expect(deps.insertQuestion).toHaveBeenCalledWith(expect.objectContaining({ position: 1 }));
  });

  it("saves the options of a multiple choice question in order (AC4)", async () => {
    const deps = makeDeps();
    await addQuestion(PERIOD_ID, multipleChoice, deps);
    expect(deps.insertOptions).toHaveBeenCalledWith([
      { period_question_id: NEW_ID, label: "Her zaman", position: 1 },
      { period_question_id: NEW_ID, label: "Bazen", position: 2 },
      { period_question_id: NEW_ID, label: "Hiçbir zaman", position: 3 },
    ]);
  });

  it("stops without a session", async () => {
    const deps = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.notSignedIn,
    });
    expect(deps.canAddQuestion).not.toHaveBeenCalled();
  });

  it("stops without permission, before reading the period", async () => {
    const deps = makeDeps({ canAddQuestion: vi.fn(async () => false) });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.forbidden,
    });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("returns field errors for an invalid form (AC1, AC2)", async () => {
    const deps = makeDeps();
    const result = await addQuestion(
      PERIOD_ID,
      { body: "  ", questionType: "", competencyId: "", relations: [] },
      deps,
    );
    expect(result).toMatchObject({ ok: false, message: MESSAGES.invalidForm });
    if (result.ok || !("fieldErrors" in result)) throw new Error("expected field errors");
    expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual([
      "body",
      "competencyId",
      "questionType",
      "relations",
    ]);
    expect(deps.insertQuestion).not.toHaveBeenCalled();
  });

  it("rejects a bad period id", async () => {
    const deps = makeDeps();
    expect(await addQuestion("1", input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
  });

  it("rejects a missing period", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => null) });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
  });

  it.each(["active", "closed"] as const)("rejects a %s period", async (status) => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status })) });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.periodNotDraft,
    });
    expect(deps.insertQuestion).not.toHaveBeenCalled();
  });

  it("rejects an unknown or inactive competency (AC1)", async () => {
    const deps = makeDeps({ isActiveCompetency: vi.fn(async () => false) });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.invalidForm,
      fieldErrors: { competencyId: [MESSAGES.competencyNotFound] },
    });
  });

  it("retries once when the position was just taken", async () => {
    const insertQuestion = vi
      .fn<AddQuestionDeps["insertQuestion"]>()
      .mockRejectedValueOnce({ code: "23505", message: "duplicate" })
      .mockResolvedValueOnce(undefined);
    const getMaxPosition = vi.fn<AddQuestionDeps["getMaxPosition"]>()
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4);
    const deps = makeDeps({ insertQuestion, getMaxPosition });

    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({ ok: true, data: { id: NEW_ID } });
    expect(insertQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ position: 5 }));
  });

  it("gives up after the second clash", async () => {
    const deps = makeDeps({
      insertQuestion: vi.fn(async () => {
        throw { code: "23505", message: "duplicate" };
      }),
    });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.saveFailed,
    });
    expect(deps.insertQuestion).toHaveBeenCalledTimes(2);
  });

  it("removes the question when its options cannot be saved", async () => {
    const deps = makeDeps({
      insertOptions: vi.fn(async () => {
        throw new Error("rls");
      }),
    });
    expect(await addQuestion(PERIOD_ID, multipleChoice, deps)).toEqual({
      ok: false,
      message: MESSAGES.saveFailed,
    });
    expect(deps.deleteQuestion).toHaveBeenCalledWith(NEW_ID);
    expect(deps.logError).toHaveBeenCalled();
  });

  it("removes a scale question when its 1–5 options cannot be saved", async () => {
    const deps = makeDeps({
      insertOptions: vi.fn(async () => {
        throw new Error("rls");
      }),
    });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toMatchObject({ ok: false });
    expect(deps.deleteQuestion).toHaveBeenCalledWith(NEW_ID);
  });

  it("hides unexpected errors behind a generic message", async () => {
    const deps = makeDeps({
      getPeriod: vi.fn(async () => {
        throw new Error("connection refused");
      }),
    });
    expect(await addQuestion(PERIOD_ID, input(), deps)).toEqual({
      ok: false,
      message: MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(expect.any(Error));
  });
});
