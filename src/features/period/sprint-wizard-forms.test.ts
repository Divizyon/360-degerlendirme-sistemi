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
      { value: "iteration:8", label: "Güz 2026 · Akran", source: "iteration", previewHref: "/donemler/new/sorular", previewQuestions: [] },
      { value: "bank", label: "Soru havuzu · Akran", source: "bank", previewHref: "/soru-havuzu?iliski=teammate", previewQuestions: [] },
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
      { value: "default", label: "Varsayılan form", source: "default", previewHref: null, previewQuestions: [] },
    ]);
    expect(Object.keys(defaultSprintWizardFormOptions())).toEqual(EVALUATION_TYPES.map((type) => type.key));
  });

  it("links the bank without a filter for a prototype type", () => {
    const own = buildSprintWizardFormOptions({ ...ROWS, bankQuestions: [{ raterTypes: ["progress_survey"] }] });
    expect(own.progress_survey).toEqual([
      { value: "bank", label: "Soru havuzu · İlerleme anketi", source: "bank", previewHref: "/soru-havuzu", previewQuestions: [] },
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

describe("form preview questions (Efe, 21 Ara)", () => {
  const q = (id: string) => ({ id, body: `Soru ${id}`, questionType: "scale", competencyName: null });

  it("previews the newest period's questions of the type and the bank questions of the type", () => {
    const options = buildSprintWizardFormOptions({
      iterations: [{ id: 8, name: "Güz 2026 Dönemi" }],
      periodQuestions: [
        { periodId: "old", iterationId: 8, periodCreatedAt: "2026-11-01", raterTypes: ["teammate"], question: q("o1") },
        { periodId: "new", iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["teammate"], question: q("n1") },
        { periodId: "new", iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["mentor"], question: q("n2") },
        { periodId: "new", iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["teammate", "self"], question: q("n3") },
      ],
      bankQuestions: [
        { raterTypes: ["teammate"], question: q("b1") },
        { raterTypes: ["mentor"], question: q("b2") },
      ],
    });
    expect(options.teammate.map((option) => option.previewQuestions.map((item) => item.id))).toEqual([
      ["n1", "n3"],
      ["b1"],
    ]);
    expect(options.technical[0]?.previewQuestions).toEqual([]);
  });
});
