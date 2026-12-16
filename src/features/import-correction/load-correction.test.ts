import { describe, expect, it, vi } from "vitest";

import {
  buildGroups,
  type ImportedResponseRow,
  LOAD_MESSAGES,
  type LoadCorrectionDeps,
  loadImportCorrection,
  type OptionRecord,
} from "./load-correction";

const IMPORT_ID = "11111111-1111-4111-8111-111111111111";

function response(overrides: Partial<ImportedResponseRow> = {}): ImportedResponseRow {
  return {
    response_id: "r1",
    row_number: 2,
    assignment_id: "a1",
    rater_type: "mentor",
    ratee_name: "Ayşe Örnek",
    rater_name: "Mehmet Örnek",
    period_question_id: "q1",
    question_body: "İletişim",
    question_type: "scale",
    question_position: 1,
    option_id: "o2",
    score: 2,
    text_answer: null,
    last_corrected_at: null,
    ...overrides,
  };
}

const OPTIONS: OptionRecord[] = [
  { id: "o2", period_question_id: "q1", label: "Orta", score: 2.5, position: 2 },
  { id: "o1", period_question_id: "q1", label: "Çok iyi", score: 4, position: 1 },
  { id: "o3", period_question_id: "q1", label: "Fikrim yok", score: null, position: 3 },
];

describe("buildGroups", () => {
  it("groups answers by file row and person, in question order", () => {
    const groups = buildGroups(
      [
        response({ response_id: "r2", question_position: 2, period_question_id: "q2", question_type: "open_ended", option_id: null, text_answer: "Yorum" }),
        response({ response_id: "r1" }),
        response({ response_id: "r3", row_number: 3, assignment_id: "a2", rater_type: "teammate", rater_name: null }),
      ],
      OPTIONS,
    );

    expect(groups.map((group) => [group.rowNumber, group.answers.map((answer) => answer.responseId)])).toEqual([
      [2, ["r1", "r2"]],
      [3, ["r3"]],
    ]);
    expect(groups[0]).toMatchObject({ rateeName: "Ayşe Örnek", raterTypeLabel: "Mentor → Üye", raterName: "Mehmet Örnek" });
    expect(groups[1]).toMatchObject({ raterTypeLabel: "Akran", raterName: null });
  });

  it("shows the option label with its score and lists the options in order", () => {
    const [group] = buildGroups([response()], OPTIONS);
    expect(group?.answers[0]).toMatchObject({
      kind: "option",
      displayValue: "Orta (2,5)",
      options: [
        { id: "o1", label: "Çok iyi (4)" },
        { id: "o2", label: "Orta (2,5)" },
        { id: "o3", label: "Fikrim yok" },
      ],
    });
  });

  it("uses the text for open-ended questions", () => {
    const [group] = buildGroups(
      [response({ question_type: "open_ended", period_question_id: "q2", option_id: null, text_answer: "Güzel" })],
      OPTIONS,
    );
    expect(group?.answers[0]).toMatchObject({ kind: "text", displayValue: "Güzel", text: "Güzel", options: [] });
  });

  it("shows an empty answer as null", () => {
    const [group] = buildGroups([response({ option_id: null, score: null })], OPTIONS);
    expect(group?.answers[0]?.displayValue).toBeNull();
  });

  it("lists every chosen option of a question with several choices, answered or not", () => {
    const row = response({ question_type: "multiple_choice", option_id: null, score: null, option_ids: ["o3", "o1"] });
    const [answered] = buildGroups([row], OPTIONS, ["q1"]);
    expect(answered?.answers[0]).toMatchObject({
      kind: "options",
      optionIds: ["o1", "o3"],
      displayValue: "Çok iyi (4), Fikrim yok",
    });

    const [empty] = buildGroups([{ ...row, option_ids: null }], OPTIONS, ["q1"]);
    expect(empty?.answers[0]).toMatchObject({ kind: "options", optionIds: [], displayValue: null });
  });
});

function makeDeps(overrides: Partial<LoadCorrectionDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canReadImports: vi.fn(async () => true),
    canCorrect: vi.fn(async () => true),
    getImport: vi.fn<LoadCorrectionDeps["getImport"]>(async () => ({
      id: IMPORT_ID,
      kind: "baseline_inventory",
      file_name: "envanter.xlsx",
      created_at: "2026-12-08T10:00:00Z",
      period_id: "p1",
    })),
    getPeriod: vi.fn<LoadCorrectionDeps["getPeriod"]>(async () => ({ title: "Başlangıç 2026", result_status: "pending" })),
    listResponses: vi.fn(async (): Promise<unknown[]> => [response()]),
    listOptions: vi.fn(async () => OPTIONS),
    listMultipleChoiceIds: vi.fn(async (): Promise<string[]> => []),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadImportCorrection", () => {
  it("loads an editable import", async () => {
    const result = await loadImportCorrection(IMPORT_ID, makeDeps());
    expect(result.ok && result.data).toMatchObject({
      fileName: "envanter.xlsx",
      kindLabel: "Başlangıç envanteri",
      periodTitle: "Başlangıç 2026",
      editable: true,
      lockedMessage: null,
    });
  });

  it("locks corrections when the results are published (AC6)", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ title: "X", result_status: "published" })) });
    const result = await loadImportCorrection(IMPORT_ID, deps);
    expect(result.ok && result.data).toMatchObject({ editable: false, lockedMessage: LOAD_MESSAGES.published });
  });

  it("is read-only without imports:update", async () => {
    const result = await loadImportCorrection(IMPORT_ID, makeDeps({ canCorrect: vi.fn(async () => false) }));
    expect(result.ok && result.data.editable).toBe(false);
  });

  it("refuses without a session or without imports:read", async () => {
    expect(await loadImportCorrection(IMPORT_ID, makeDeps({ getUserId: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: LOAD_MESSAGES.notSignedIn,
    });
    const deps = makeDeps({ canReadImports: vi.fn(async () => false) });
    expect(await loadImportCorrection(IMPORT_ID, deps)).toEqual({ ok: false, message: LOAD_MESSAGES.forbidden });
    expect(deps.getImport).not.toHaveBeenCalled();
  });

  it("reports a missing or invalid import as not found", async () => {
    expect(await loadImportCorrection("x", makeDeps())).toEqual({ ok: false, message: LOAD_MESSAGES.notFound });
    expect(await loadImportCorrection(IMPORT_ID, makeDeps({ getImport: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: LOAD_MESSAGES.notFound,
    });
  });

  it("refuses a question upload, which has no answers", async () => {
    const deps = makeDeps({
      getImport: vi.fn(async () => ({ id: IMPORT_ID, kind: "questions", file_name: "s.csv", created_at: "", period_id: null })),
    });
    expect(await loadImportCorrection(IMPORT_ID, deps)).toEqual({ ok: false, message: LOAD_MESSAGES.notResponseImport });
  });

  it("does not ask for options when there are no answers", async () => {
    const deps = makeDeps({ listResponses: vi.fn(async () => []) });
    const result = await loadImportCorrection(IMPORT_ID, deps);
    expect(result.ok && result.data.groups).toEqual([]);
    expect(deps.listOptions).not.toHaveBeenCalled();
  });

  it("hides database errors and logs them", async () => {
    const deps = makeDeps({ listResponses: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(await loadImportCorrection(IMPORT_ID, deps)).toEqual({ ok: false, message: LOAD_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalled();
  });
});
