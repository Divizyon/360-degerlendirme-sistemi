import { describe, expect, it, vi } from "vitest";

import { loadQuestions, type LoadQuestionsDeps } from "./load-questions";
import { MESSAGES } from "./messages";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";

const questionRows = [
  {
    id: "q2",
    position: 2,
    body: "Seçenekli soru",
    question_type: "multiple_choice",
    competency_id: "c1",
    allow_multiple: false,
    rater_types: ["member_to_program_team", "self"],
    competencies: { name: "İletişim" },
    question_options: [
      { id: "o2", label: "Hayır", position: 2, next_question_id: null, ends_form: true, score: 1 },
      { id: "o1", label: "Evet", position: 1, next_question_id: "q3", ends_form: false, score: null },
    ],
  },
  {
    id: "q1",
    position: 1,
    body: "Ölçek sorusu",
    question_type: "scale",
    competency_id: "c2",
    allow_multiple: false,
    rater_types: ["teammate", "some_future_value"],
    competencies: { name: "Takım çalışması" },
    question_options: [],
  },
];

function makeDeps(overrides: Partial<LoadQuestionsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canReadQuestions: vi.fn(async () => true),
    getPeriod: vi.fn(async (): Promise<unknown> => ({ id: PERIOD_ID, title: null, status: "draft", source: "system", iteration_id: 7 })),
    listCompetencies: vi.fn(async (): Promise<unknown> => [
      { id: "c2", name: "Takım çalışması" },
      { id: "c1", name: "İletişim" },
    ]),
    listQuestions: vi.fn(async (): Promise<unknown> => questionRows),
    logError: vi.fn(),
    ...overrides,
  } satisfies LoadQuestionsDeps;
}

describe("loadQuestions (AC6)", () => {
  it("shows inventory set questions (no competency) read-only, also in a draft period", async () => {
    const listQuestions = vi.fn(async (): Promise<unknown> => [
      { ...questionRows[0], competency_id: null, competencies: null },
    ]);
    const result = await loadQuestions(PERIOD_ID, makeDeps({ listQuestions }));
    if (!result.ok) throw new Error(result.message);

    expect(result.data).toMatchObject({ canEdit: false, fromInventorySet: true, iterationId: 7 });
    expect(result.data.questions[0]).toMatchObject({ competencyId: null, competencyName: "—" });
  });

  it("marks an inventory period, whose questions are defined for the iteration", async () => {
    const isInventory = async (source: string) => {
      const getPeriod = async () => ({ id: PERIOD_ID, title: null, status: "draft", source, iteration_id: 7 });
      const result = await loadQuestions(PERIOD_ID, makeDeps({ getPeriod: vi.fn(getPeriod) }));
      return result.ok && result.data.isInventory;
    };
    expect(await isInventory("end_inventory")).toBe(true);
    expect(await isInventory("system")).toBe(false);
  });

  it("lists questions in order with type, competency and relations", async () => {
    const result = await loadQuestions(PERIOD_ID, makeDeps());
    if (!result.ok) throw new Error(result.message);

    expect(result.data.canEdit).toBe(true);
    expect(result.data.competencies.map((c) => c.name)).toEqual(["İletişim", "Takım çalışması"]);
    expect(result.data.questions).toEqual([
      {
        id: "q1",
        position: 1,
        body: "Ölçek sorusu",
        questionType: "scale",
        competencyId: "c2",
        competencyName: "Takım çalışması",
        relations: ["teammate"],
        allowMultiple: false,
        options: [],
      },
      {
        id: "q2",
        position: 2,
        body: "Seçenekli soru",
        questionType: "multiple_choice",
        competencyId: "c1",
        competencyName: "İletişim",
        relations: ["self", "member_to_program_team"],
        allowMultiple: false,
        options: [
          { id: "o1", label: "Evet", nextQuestionId: "q3", endsForm: false, score: null },
          { id: "o2", label: "Hayır", nextQuestionId: null, endsForm: true, score: 1 },
        ],
      },
    ]);
  });

  it("does not allow editing outside a draft period", async () => {
    const deps = makeDeps({
      getPeriod: vi.fn(async (): Promise<unknown> => ({ id: PERIOD_ID, title: "S1", status: "active" })),
    });
    const result = await loadQuestions(PERIOD_ID, deps);
    expect(result.ok && result.data.canEdit).toBe(false);
  });

  it("stops without a session or permission", async () => {
    expect(await loadQuestions(PERIOD_ID, makeDeps({ getUserId: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: MESSAGES.notSignedIn,
    });
    expect(
      await loadQuestions(PERIOD_ID, makeDeps({ canReadQuestions: vi.fn(async () => false) })),
    ).toEqual({ ok: false, message: MESSAGES.forbidden });
  });

  it("reports a missing period", async () => {
    expect(await loadQuestions(PERIOD_ID, makeDeps({ getPeriod: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
    expect(await loadQuestions("not-a-uuid", makeDeps())).toEqual({
      ok: false,
      message: MESSAGES.periodNotFound,
    });
  });

  it("logs rows in an unexpected shape and shows a generic message", async () => {
    const deps = makeDeps({ listQuestions: vi.fn(async (): Promise<unknown> => [{ id: 1 }]) });
    expect(await loadQuestions(PERIOD_ID, deps)).toEqual({ ok: false, message: MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalled();
  });
});
