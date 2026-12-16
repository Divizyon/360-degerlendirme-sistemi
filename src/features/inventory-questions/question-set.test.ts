import { describe, expect, it, vi } from "vitest";

import {
  loadQuestionSet,
  type LoadQuestionSetDeps,
  QUESTION_SET_MESSAGES,
  saveQuestionSet,
  type SaveQuestionSetDeps,
} from "./question-set";

const FORBIDDEN = "Bu işlem için yetkiniz yok.";
const denied = async () => ({ ok: false as const, message: FORBIDDEN });

const iterations = [
  { id: 1, name: "İterasyon 1", startsOn: "2026-09-01", endsOn: "2026-11-30" },
  { id: 2, name: "İterasyon 2", startsOn: "2026-12-01", endsOn: "2027-02-28" },
  { id: 3, name: "İterasyon 3", startsOn: "2027-03-01", endsOn: "2027-05-31" },
];

function setQuestion(position: number, body: string) {
  return {
    position,
    section: "Genel",
    body,
    question_type: "open_ended",
    allow_multiple: false,
    is_scored: false,
    options: [],
  };
}

function loadDeps(overrides: Partial<LoadQuestionSetDeps> = {}) {
  return {
    authorize: vi.fn<LoadQuestionSetDeps["authorize"]>(async () => ({ ok: true })),
    listIterations: vi.fn<LoadQuestionSetDeps["listIterations"]>(async () => iterations),
    getSet: vi.fn<LoadQuestionSetDeps["getSet"]>(async () => null),
    today: () => "2026-12-16",
    logError: vi.fn<LoadQuestionSetDeps["logError"]>(),
    ...overrides,
  };
}

describe("loadQuestionSet", () => {
  it.each([
    ["the one of the address", "1", "2026-12-16", 1],
    ["the running one", undefined, "2026-12-16", 2],
    ["the running one for an unknown id", "99", "2026-12-16", 2],
    ["the newest outside every iteration", undefined, "2028-01-01", 3],
  ])("selects %s", async (_, requested, today, expected) => {
    const deps = loadDeps({ today: () => today });
    const result = await loadQuestionSet(requested, deps);

    expect(result).toMatchObject({ ok: true, data: { selectedId: expected, isLocked: false, questions: [] } });
    expect(deps.getSet).toHaveBeenCalledWith(expected);
  });

  it("returns the questions in order and whether the set is locked", async () => {
    const getSet = async () => ({
      locked_at: "2026-12-10T10:00:00Z",
      inventory_set_questions: [setQuestion(2, "İkinci"), setQuestion(1, "Birinci")],
    });
    const result = await loadQuestionSet("2", loadDeps({ getSet }));

    if (!result.ok) throw new Error(result.message);
    expect(result.data.isLocked).toBe(true);
    expect(result.data.questions.map((question) => question.body)).toEqual(["Birinci", "İkinci"]);
  });

  it("selects nothing when there is no iteration", async () => {
    const deps = loadDeps({ listIterations: async () => [] });
    expect(await loadQuestionSet(undefined, deps)).toMatchObject({ ok: true, data: { selectedId: null } });
    expect(deps.getSet).not.toHaveBeenCalled();
  });

  it("reads nothing when denied and hides the details of a database error", async () => {
    const closed = loadDeps({ authorize: denied });
    expect(await loadQuestionSet("1", closed)).toEqual({ ok: false, message: FORBIDDEN });
    expect(closed.listIterations).not.toHaveBeenCalled();

    const error = new Error("relation does not exist");
    const broken = loadDeps({ getSet: async () => Promise.reject(error) });
    expect(await loadQuestionSet("1", broken)).toEqual({ ok: false, message: QUESTION_SET_MESSAGES.loadFailed });
    expect(broken.logError).toHaveBeenCalledWith(error);
  });
});

const input = { questions: [{ section: "Genel", body: "Not", kind: "open_ended", options: [] }] };

function saveDeps(overrides: Partial<SaveQuestionSetDeps> = {}) {
  return {
    authorize: vi.fn<SaveQuestionSetDeps["authorize"]>(async () => ({ ok: true })),
    saveSet: vi.fn<SaveQuestionSetDeps["saveSet"]>(async () => {}),
    logError: vi.fn<SaveQuestionSetDeps["logError"]>(),
    ...overrides,
  };
}

describe("saveQuestionSet", () => {
  it("saves the checked questions", async () => {
    const deps = saveDeps();
    expect(await saveQuestionSet(2, input, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.saveSet).toHaveBeenCalledWith(2, [
      { section: "Genel", body: "Not", question_type: "open_ended", allow_multiple: false, is_scored: false, options: [] },
    ]);
  });

  it("checks permission first, then the iteration and the form", async () => {
    const closed = saveDeps({ authorize: denied });
    expect(await saveQuestionSet("x", {}, closed)).toEqual({ ok: false, message: FORBIDDEN });

    const deps = saveDeps();
    expect(await saveQuestionSet("x", input, deps)).toEqual({
      ok: false,
      message: QUESTION_SET_MESSAGES.iterationNotFound,
    });
    expect(await saveQuestionSet(2, { questions: [] }, deps)).toEqual({
      ok: false,
      message: QUESTION_SET_MESSAGES.invalidForm,
    });
    expect(closed.saveSet).not.toHaveBeenCalled();
    expect(deps.saveSet).not.toHaveBeenCalled();
  });

  it("shows the database's own rule message, but no other database error", async () => {
    const failWith = (code: string, message: string) =>
      saveDeps({ saveSet: async () => Promise.reject(Object.assign(new Error(message), { code })) });

    expect(await saveQuestionSet(2, input, failWith("P0001", "Soru seti kilitli."))).toEqual({
      ok: false,
      message: "Soru seti kilitli.",
    });
    const broken = failWith("42P01", "relation does not exist");
    expect(await saveQuestionSet(2, input, broken)).toEqual({ ok: false, message: QUESTION_SET_MESSAGES.saveFailed });
    expect(broken.logError).toHaveBeenCalledOnce();
  });
});
