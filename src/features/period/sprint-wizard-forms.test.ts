import { describe, expect, it, vi } from "vitest";

import { EVALUATION_TYPES } from "./evaluation-types";
import {
  buildSprintWizardFormOptions,
  chosenFormOption,
  defaultSprintWizardFormOptions,
  initialSprintWizardFormChoices,
  loadSprintWizardFormOptions,
  SPRINT_WIZARD_FORMS_MESSAGES,
  type SprintWizardFormSourceRows,
  loadSprintWizardFormPreview,
  previewQuestionsFor,
  previewRelations,
  questionIdsToCopy,
  TYPE_PICKER_RELATION,
  withSelectedQuestions,
  SPRINT_WIZARD_FORM_PREVIEW_MESSAGES,
} from "./sprint-wizard-forms";

const ROWS: SprintWizardFormSourceRows = {
  iterations: [
    { id: 8, name: "Güz 2026 Dönemi" },
    { id: 7, name: "Yaz 2026 Dönemi" },
  ],
  periodQuestions: [
    { periodId: "old", iterationId: 8, periodCreatedAt: "2026-11-01T00:00:00Z", raterTypes: ["teammate"] },
    { periodId: "new", iterationId: 8, periodCreatedAt: "2026-12-01T00:00:00Z", raterTypes: ["teammate", "self"] },
    { periodId: "y1", iterationId: 7, periodCreatedAt: "2026-07-01T00:00:00Z", raterTypes: ["member_to_lead"] },
    { periodId: "x", iterationId: null, periodCreatedAt: "2026-12-05T00:00:00Z", raterTypes: ["mentor"] },
  ],
  bankQuestions: [{ raterTypes: ["teammate", "mentor"] }],
};

describe("buildSprintWizardFormOptions", () => {
  const options = buildSprintWizardFormOptions(ROWS);

  it("lists iterations with questions first, then the bank, previewing the newest period", () => {
    expect(options.teammate).toEqual([
      { value: "iteration:8", label: "Güz 2026 · Akran", source: "iteration", preview: { source: "period", periodId: "new" } },
      { value: "bank", label: "Soru havuzu · Akran", source: "bank", preview: { source: "bank" } },
    ]);
  });

  it("matches either direction of a two-way type", () => {
    expect(options.lead.map((option) => option.label)).toEqual(["Yaz 2026 · Lead"]);
  });

  it("skips periods without an iteration", () => {
    expect(options.mentor.map((option) => option.value)).toEqual(["bank"]);
  });

  it("falls back to 'Varsayılan form' without a source", () => {
    expect(options.technical).toEqual([
      { value: "default", label: "Varsayılan form", source: "default", preview: null },
    ]);
    expect(Object.keys(defaultSprintWizardFormOptions())).toEqual(EVALUATION_TYPES.map((type) => type.key));
  });

  it("offers the bank for a prototype type too", () => {
    const own = buildSprintWizardFormOptions({ ...ROWS, bankQuestions: [{ raterTypes: ["progress_survey"] }] });
    expect(own.progress_survey).toEqual([
      { value: "bank", label: "Soru havuzu · İlerleme anketi", source: "bank", preview: { source: "bank" } },
    ]);
  });
});

describe("choices", () => {
  const options = buildSprintWizardFormOptions(ROWS);

  it("starts with the first option of each type", () => {
    const choices = initialSprintWizardFormChoices(options);
    expect(choices.teammate).toBe("iteration:8");
    expect(choices.technical).toBe("default");
  });

  it("finds the chosen option, falling back to the first", () => {
    expect(chosenFormOption(options, { teammate: "bank" }, "teammate")?.label).toBe("Soru havuzu · Akran");
    expect(chosenFormOption(options, { teammate: "gone" }, "teammate")?.value).toBe("iteration:8");
  });
});

describe("loadSprintWizardFormOptions", () => {
  it("checks permission before reading", async () => {
    const readSources = vi.fn();
    const result = await loadSprintWizardFormOptions({
      authorize: async () => ({ ok: false, message: "Yetkin yok." }),
      readSources,
    });
    expect(result).toEqual({ ok: false, message: "Yetkin yok." });
    expect(readSources).not.toHaveBeenCalled();
  });

  it("builds the options", async () => {
    const result = await loadSprintWizardFormOptions({ authorize: async () => ({ ok: true }), readSources: async () => ROWS });
    expect(result.ok && result.data.teammate[0].label).toBe("Güz 2026 · Akran");
  });

  it("hides read errors behind a Turkish message", async () => {
    const logError = vi.fn();
    const result = await loadSprintWizardFormOptions({
      authorize: async () => ({ ok: true }),
      readSources: async () => {
        throw new Error("relation does not exist");
      },
      logError,
    });
    expect(result).toEqual({ ok: false, message: SPRINT_WIZARD_FORMS_MESSAGES.unexpected });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("form preview (Efe, 21 Ara)", () => {
  const PERIOD_ID = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";
  const q = (id: string, raterTypes: string[] = ["teammate"]) => ({
    id,
    body: `Soru ${id}`,
    position: 1,
    question_type: "scale" as const,
    competencyName: null,
    options: [],
    raterTypes,
  });

  it("previewRelations / previewQuestionsFor: one relation's questions, numbered again", () => {
    const questions = [q("r1", ["member_to_mentor"]), q("f1", ["mentor"]), q("f2", ["mentor"])];
    // The type's order: forward (mentor → üye) first.
    expect(previewRelations("mentor", questions)).toEqual(["mentor", "member_to_mentor"]);
    const forward = previewQuestionsFor(questions, "mentor");
    expect(forward.map((item) => [item.id, item.position])).toEqual([
      ["f1", 1],
      ["f2", 2],
    ]);
    expect(forward[0]).not.toHaveProperty("raterTypes");
    expect(previewQuestionsFor(questions, "member_to_mentor").map((item) => item.id)).toEqual(["r1"]);
    expect(previewRelations("technical", questions)).toEqual([]);
  });

  it("loadSprintWizardFormPreview: permission first, then the input, then only the type's questions", async () => {
    const readQuestions = vi.fn(async () => [q("t1"), q("m1", ["mentor"]), q("s1", ["self", "teammate"])]);
    const ok = await loadSprintWizardFormPreview(
      { source: "period", typeKey: "teammate", periodId: PERIOD_ID },
      { authorize: async () => ({ ok: true }), readQuestions },
    );
    expect(readQuestions).toHaveBeenCalledWith({ source: "period", typeKey: "teammate", periodId: PERIOD_ID }, ["teammate"]);
    expect(ok.ok && ok.data.map((item) => item.id)).toEqual(["t1", "s1"]);

    // Denied: nothing is read, the guard's message is returned.
    const denied = vi.fn();
    expect(
      await loadSprintWizardFormPreview({ source: "bank", typeKey: "mentor" }, {
        authorize: async () => ({ ok: false, message: "Yetkiniz yok." }),
        readQuestions: denied,
      }),
    ).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(denied).not.toHaveBeenCalled();

    // Bad input (unknown type, period id not a uuid): a message, nothing read.
    for (const input of [{ source: "bank", typeKey: "nope" }, { source: "period", typeKey: "self", periodId: "x" }]) {
      expect(
        await loadSprintWizardFormPreview(input, { authorize: async () => ({ ok: true }), readQuestions: denied }),
      ).toEqual({ ok: false, message: SPRINT_WIZARD_FORM_PREVIEW_MESSAGES.invalid });
    }
    expect(denied).not.toHaveBeenCalled();

    // A read error is logged and becomes a Turkish message without details.
    const logError = vi.fn();
    expect(
      await loadSprintWizardFormPreview({ source: "bank", typeKey: "self" }, {
        authorize: async () => ({ ok: true }),
        readQuestions: async () => {
          throw new Error("db");
        },
        logError,
      }),
    ).toEqual({ ok: false, message: SPRINT_WIZARD_FORM_PREVIEW_MESSAGES.unexpected });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("Soru seç: picked questions as a form (Efe, 21 Ara)", () => {
  const options = buildSprintWizardFormOptions({
    iterations: [],
    periodQuestions: [],
    bankQuestions: [{ raterTypes: ["teammate"] }],
  });

  it("adds 'Seçilen sorular (N)' first for a type with picked questions", () => {
    const shown = withSelectedQuestions(options, { teammate: ["a", "b"] });
    expect(shown.teammate[0]).toEqual({
      value: "selected",
      label: "Seçilen sorular (2)",
      source: "selected",
      preview: { source: "selected", questionIds: ["a", "b"] },
    });
    expect(shown.teammate[1]?.value).toBe("bank");
    expect(shown.self).toEqual(options.self);
    expect(withSelectedQuestions(shown, {}).teammate).toEqual(options.teammate);
  });

  it("copies the picked questions of the selected types whose form is 'Seçilen sorular', once each", () => {
    const selected = { teammate: ["a", "b"], self: ["b", "c"], mentor: ["d"] };
    expect(questionIdsToCopy(["self", "teammate"], { teammate: "selected", self: "selected", mentor: "selected" }, selected)).toEqual([
      "b",
      "c",
      "a",
    ]);
    // Another form chosen, or the type not selected: not copied.
    expect(questionIdsToCopy(["teammate"], { teammate: "bank" }, selected)).toEqual([]);
    expect(questionIdsToCopy(["self"], { mentor: "selected" }, selected)).toEqual([]);
  });

  it("the picker starts on the type's relation; types without a bank relation get null", () => {
    expect(TYPE_PICKER_RELATION).toMatchObject({ self: "self", teammate: "teammate", mentor: "mentor", lead: null, technical: null, progress_survey: null });
  });

  it("previews picked questions by id", async () => {
    const id = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";
    const readQuestions = vi.fn(async () => []);
    await loadSprintWizardFormPreview(
      { source: "selected", typeKey: "teammate", questionIds: [id] },
      { authorize: async () => ({ ok: true }), readQuestions },
    );
    expect(readQuestions).toHaveBeenCalledWith({ source: "selected", typeKey: "teammate", questionIds: [id] }, ["teammate"]);
  });
});
