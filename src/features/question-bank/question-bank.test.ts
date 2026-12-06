import { describe, expect, it, vi } from "vitest";

import {
  loadBankQuestionForEdit,
  loadQuestionBank,
  QUESTION_BANK_MESSAGES,
  updateBankQuestion,
  type BankCompetency,
  type BankQuestionRow,
  type UpdateBankQuestionDeps,
} from "./question-bank";
import { BANK_MESSAGES, EMPTY_BANK_FILTER } from "./schemas";

const ACTIVE_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "33333333-3333-4333-8333-333333333333";
const INACTIVE_ID = "44444444-4444-4444-8444-444444444444";
const QUESTION_ID = "22222222-2222-4222-8222-222222222222";

const competencies: BankCompetency[] = [
  { id: OTHER_ID, name: "İletişim", isActive: true },
  { id: ACTIVE_ID, name: "Çözüm odaklılık", isActive: true },
  { id: INACTIVE_ID, name: "Eski yetkinlik", isActive: false },
];

const multipleChoiceRow: BankQuestionRow = {
  id: QUESTION_ID,
  body: "Toplantılara hazırlıklı gelir.",
  competencyId: ACTIVE_ID,
  questionType: "multiple_choice",
  options: [
    { label: "Her zaman", score: 5 },
    { label: "Bazen", score: null },
  ],
};

const allow = async () => ({ ok: true as const });
const deny = async () => ({ ok: false as const, message: "Bu işlem için yetkiniz yok." });

describe("loadQuestionBank", () => {
  it("checks permission before reading", async () => {
    const listBankQuestions = vi.fn();
    const result = await loadQuestionBank(EMPTY_BANK_FILTER, {
      authorize: deny,
      listCompetencies: vi.fn(),
      listBankQuestions,
    });
    expect(result).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(listBankQuestions).not.toHaveBeenCalled();
  });

  it("passes the filter on and builds the list", async () => {
    const filter = { competencyId: ACTIVE_ID, questionType: null };
    const listBankQuestions = vi.fn(async () => [
      multipleChoiceRow,
      { ...multipleChoiceRow, id: "q2", questionType: "scale" as const, competencyId: "unknown" },
    ]);

    const result = await loadQuestionBank(filter, {
      authorize: allow,
      listCompetencies: async () => competencies,
      listBankQuestions,
    });

    expect(listBankQuestions).toHaveBeenCalledWith(filter);
    expect(result).toEqual({
      ok: true,
      data: {
        filter,
        competencies: [competencies[1], competencies[2], competencies[0]],
        questions: [
          {
            id: QUESTION_ID,
            body: "Toplantılara hazırlıklı gelir.",
            competencyName: "Çözüm odaklılık",
            questionType: "multiple_choice",
            questionTypeLabel: "Çoktan seçmeli",
            optionLabels: ["Her zaman", "Bazen"],
          },
          {
            id: "q2",
            body: "Toplantılara hazırlıklı gelir.",
            competencyName: "—",
            questionType: "scale",
            questionTypeLabel: "Ölçek (1–5)",
            optionLabels: [],
          },
        ],
      },
    });
  });

  it("logs unexpected errors and shows a generic message", async () => {
    const logError = vi.fn();
    const result = await loadQuestionBank(EMPTY_BANK_FILTER, {
      authorize: allow,
      listCompetencies: async () => competencies,
      listBankQuestions: async () => {
        throw new Error("db down");
      },
      logError,
    });
    expect(result).toEqual({ ok: false, message: QUESTION_BANK_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("loadBankQuestionForEdit", () => {
  const deps = {
    authorize: allow,
    getBankQuestion: async (id: string) => (id === QUESTION_ID ? multipleChoiceRow : null),
    listCompetencies: async () => competencies,
  };

  it("returns the question and the active competencies", async () => {
    const result = await loadBankQuestionForEdit(QUESTION_ID, deps);
    expect(result).toEqual({
      ok: true,
      data: {
        question: {
          id: QUESTION_ID,
          body: "Toplantılara hazırlıklı gelir.",
          competencyId: ACTIVE_ID,
          questionType: "multiple_choice",
          optionLabels: ["Her zaman", "Bazen"],
        },
        competencies: [competencies[1], competencies[0]],
      },
    });
  });

  it("keeps the question's own inactive competency in the list", async () => {
    const result = await loadBankQuestionForEdit(QUESTION_ID, {
      ...deps,
      getBankQuestion: async () => ({ ...multipleChoiceRow, competencyId: INACTIVE_ID }),
    });
    expect(result.ok && result.data.competencies.map((c) => c.id)).toEqual([
      ACTIVE_ID,
      INACTIVE_ID,
      OTHER_ID,
    ]);
  });

  it("leaves the type empty when the form does not offer it", async () => {
    const result = await loadBankQuestionForEdit(QUESTION_ID, {
      ...deps,
      getBankQuestion: async () => ({ ...multipleChoiceRow, questionType: "true_false" }),
    });
    expect(result.ok && result.data.question).toMatchObject({ questionType: "", optionLabels: [] });
  });

  it("says not found for an unknown or broken id", async () => {
    const notFound = { ok: false, message: QUESTION_BANK_MESSAGES.notFound };
    expect(await loadBankQuestionForEdit(OTHER_ID, deps)).toEqual(notFound);
    expect(await loadBankQuestionForEdit("abc", deps)).toEqual(notFound);
  });

  it("checks permission first", async () => {
    const getBankQuestion = vi.fn();
    await loadBankQuestionForEdit(QUESTION_ID, { ...deps, authorize: deny, getBankQuestion });
    expect(getBankQuestion).not.toHaveBeenCalled();
  });
});

describe("updateBankQuestion", () => {
  function makeDeps(overrides: Partial<UpdateBankQuestionDeps> = {}) {
    const deps = {
      authorize: allow,
      getBankQuestion: vi.fn(async (id: string) => (id === QUESTION_ID ? multipleChoiceRow : null)),
      listCompetencies: vi.fn(async () => competencies),
      updateBankQuestion: vi.fn(async () => true),
      logError: vi.fn(),
      ...overrides,
    };
    return deps;
  }

  const input = {
    id: QUESTION_ID,
    body: " Toplantılara  hazırlıklı gelir. ",
    competencyId: OTHER_ID,
    questionType: "multiple_choice",
    options: [{ label: "her zaman" }, { label: "Hiç" }],
  };

  it("saves the cleaned values and keeps scores of kept options", async () => {
    const deps = makeDeps();
    expect(await updateBankQuestion(input, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.updateBankQuestion).toHaveBeenCalledWith(QUESTION_ID, {
      body: "Toplantılara hazırlıklı gelir.",
      competency_id: OTHER_ID,
      question_type: "multiple_choice",
      options: [
        { label: "her zaman", score: 5 },
        { label: "Hiç", score: null },
      ],
    });
  });

  it("checks permission before reading the input", async () => {
    const deps = makeDeps({ authorize: deny });
    expect(await updateBankQuestion({}, deps)).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
    expect(deps.getBankQuestion).not.toHaveBeenCalled();
  });

  it("returns field errors for an invalid form", async () => {
    const deps = makeDeps();
    const result = await updateBankQuestion({ ...input, body: " " }, deps);
    expect(result).toEqual({
      ok: false,
      message: QUESTION_BANK_MESSAGES.invalidForm,
      fieldErrors: { body: [BANK_MESSAGES.bodyRequired] },
    });
    expect(deps.updateBankQuestion).not.toHaveBeenCalled();
  });

  it("says not found when the question is gone", async () => {
    const notFound = { ok: false, message: QUESTION_BANK_MESSAGES.notFound };
    expect(await updateBankQuestion({ ...input, id: OTHER_ID }, makeDeps())).toEqual(notFound);
    expect(
      await updateBankQuestion(input, makeDeps({ updateBankQuestion: vi.fn(async () => false) })),
    ).toEqual(notFound);
  });

  it("does not move a question to an inactive or unknown competency", async () => {
    for (const competencyId of [INACTIVE_ID, "55555555-5555-4555-8555-555555555555"]) {
      const deps = makeDeps();
      const result = await updateBankQuestion({ ...input, competencyId }, deps);
      expect(result).toMatchObject({ ok: false, message: QUESTION_BANK_MESSAGES.competencyInactive });
      expect(deps.updateBankQuestion).not.toHaveBeenCalled();
    }
  });

  it("lets a question keep its own inactive competency", async () => {
    const deps = makeDeps({
      getBankQuestion: vi.fn(async () => ({ ...multipleChoiceRow, competencyId: INACTIVE_ID })),
    });
    const result = await updateBankQuestion({ ...input, competencyId: INACTIVE_ID }, deps);
    expect(result).toEqual({ ok: true, data: undefined });
  });

  it("logs unexpected errors and shows a generic message", async () => {
    const deps = makeDeps({
      updateBankQuestion: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await updateBankQuestion(input, deps)).toEqual({
      ok: false,
      message: QUESTION_BANK_MESSAGES.updateFailed,
    });
    expect(deps.logError).toHaveBeenCalledOnce();
  });
});
