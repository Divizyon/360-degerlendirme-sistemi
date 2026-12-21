import { describe, expect, it, vi } from "vitest";

import type { SprintWizardQuestionPool } from "./sprint-wizard-forms";
import {
  defaultQuestionWeights,
  defaultTypeWeights,
  effectiveQuestionWeights,
  effectiveTypeWeights,
  parseWeightText,
  questionWeightProblems,
  saveSprintWizardWeights,
  scoringGroups,
  typeWeightsError,
  weightedTypeKeys,
  weightsToSave,
  type SaveSprintWizardWeightsDeps,
} from "./sprint-wizard-weights";

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

// Öz + Akran share s1..s3 (İletişim) and s4 (Takım); a1 is Akran only; o1 is open ended.
const POOL: SprintWizardQuestionPool = [
  { id: "s1", raterTypes: ["self", "teammate", "mentor"], questionType: "scale", competencyName: "İletişim", body: "Açık iletişim kurar." },
  { id: "s2", raterTypes: ["self", "teammate", "mentor"], questionType: "multiple_choice", competencyName: "İletişim" },
  { id: "s3", raterTypes: ["self", "teammate", "mentor"], questionType: "scale", competencyName: "İletişim" },
  { id: "s4", raterTypes: ["self", "teammate", "mentor", "member_to_mentor"], questionType: "scale", competencyName: "Takım" },
  { id: "o1", raterTypes: ["teammate", "mentor"], questionType: "open_ended", competencyName: "İletişim" },
  { id: "a1", raterTypes: ["teammate"], questionType: "scale", competencyName: "İletişim" },
  { id: "l1", raterTypes: ["lead"], questionType: "scale", competencyName: "İletişim" },
];

describe("type weights", () => {
  it("weights only Öz, Akran and Mentor, in that order", () => {
    expect(weightedTypeKeys(["lead", "mentor", "technical", "self"])).toEqual(["self", "mentor"]);
  });

  it("defaults to 20 / 40 / 40, else equal shares", () => {
    expect(defaultTypeWeights(["self", "teammate", "mentor"])).toEqual({ self: "20", teammate: "40", mentor: "40" });
    expect(defaultTypeWeights(["self", "mentor"])).toEqual({ self: "50", mentor: "50" });
    expect(defaultTypeWeights(["teammate"])).toEqual({ teammate: "100" });
  });

  it("shows typed values over defaults, for the selected types only", () => {
    expect(effectiveTypeWeights(["self", "teammate", "mentor"], { self: "10", lead: "5" } as never)).toEqual({
      self: "10",
      teammate: "40",
      mentor: "40",
    });
    expect(effectiveTypeWeights(["lead"], { self: "10" })).toEqual({});
  });

  it("asks for a total of 100 and values in range", () => {
    const all = ["self", "teammate", "mentor"] as const;
    expect(typeWeightsError(all, {})).toBeNull();
    expect(typeWeightsError(all, { self: "10", teammate: "40", mentor: "35" })).toBe(
      "Ağırlıkların toplamı %100 olmalıdır (şu an %85).",
    );
    expect(typeWeightsError(all, { self: "33.33", teammate: "33,33", mentor: "33.34" })).toBeNull();
    expect(typeWeightsError(all, { self: "0", teammate: "60", mentor: "40" })).toBe(
      "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.",
    );
    expect(typeWeightsError(all, { self: "", teammate: "60", mentor: "40" })).toBe(
      "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.",
    );
    expect(typeWeightsError(["lead"], {})).toBeNull();
  });

  it("parses typed numbers with a dot or a comma", () => {
    expect(parseWeightText("12,5")).toBe(12.5);
    expect(parseWeightText(" 40 ")).toBe(40);
    expect(parseWeightText("-1")).toBeNull();
    expect(parseWeightText("abc")).toBeNull();
    expect(parseWeightText(undefined)).toBeNull();
  });
});

describe("question weights", () => {
  it("groups each type's scored questions by competency; open ended and other relations stay out", () => {
    const groups = scoringGroups(["self", "teammate", "lead"], POOL, {});
    expect(groups).toEqual([
      { typeKey: "self", competency: "İletişim", questionIds: ["s1", "s2", "s3"] },
      { typeKey: "self", competency: "Takım", questionIds: ["s4"] },
      { typeKey: "teammate", competency: "İletişim", questionIds: ["s1", "s2", "s3", "a1"] },
      { typeKey: "teammate", competency: "Takım", questionIds: ["s4"] },
    ]);
  });

  it("follows the edited lists (a removed question is out of the group)", () => {
    const groups = scoringGroups(["self"], POOL, { self: ["s3", "s1"] });
    expect(groups).toEqual([{ typeKey: "self", competency: "İletişim", questionIds: ["s3", "s1"] }]);
  });

  it("defaults to equal shares per group; a shared question keeps its first share", () => {
    const groups = scoringGroups(["self", "teammate"], POOL, {});
    expect(defaultQuestionWeights(groups)).toEqual({ s1: "33.33", s2: "33.33", s3: "33.34", s4: "100", a1: "25" });
  });

  it("names the shared question when a group cannot reach 100", () => {
    const groups = scoringGroups(["self", "teammate"], POOL, {});
    const problems = questionWeightProblems(groups, {}, POOL);
    expect(problems).toEqual([
      {
        typeKey: "teammate",
        message:
          "Akran • İletişim: Ağırlıkların toplamı %100 olmalıdır (şu an %125). «Açık iletişim kurar.» sorusu Öz türünde de var; ağırlığı her yerde aynıdır.",
      },
    ]);
    // Akran's own a1 cannot fix it without breaking Öz: only shared values can.
    const fixed = { s1: "25", s2: "25", s3: "50", a1: "0.01" };
    expect(questionWeightProblems(groups, fixed, POOL).map((p) => p.typeKey)).toEqual(["teammate"]);
  });

  it("passes when every group adds up to 100, and flags values out of range", () => {
    const groups = scoringGroups(["self"], POOL, {});
    expect(questionWeightProblems(groups, { s1: "50", s2: "25", s3: "25" }, POOL)).toEqual([]);
    expect(questionWeightProblems(groups, { s1: "0", s2: "50", s3: "50" }, POOL)).toEqual([
      { typeKey: "self", message: "Öz • İletişim: Ağırlık 0'dan büyük, en fazla 100 olmalıdır." },
    ]);
  });

  it("shows typed values for questions still in a group only", () => {
    const groups = scoringGroups(["self"], POOL, { self: ["s1", "s4"] });
    expect(effectiveQuestionWeights(groups, { s1: "70", s2: "5" })).toEqual({ s1: "70", s4: "100" });
  });
});

describe("weightsToSave", () => {
  it("gives the type and question weights as numbers", () => {
    const groups = scoringGroups(["self", "lead"], POOL, { self: ["s1", "s2"] });
    expect(weightsToSave(["self", "lead"], {}, groups, { s1: "60", s2: "40" })).toEqual({
      typeWeights: [{ evaluationType: "self", weight: 100 }],
      questionWeights: [
        { bankQuestionId: "s1", weight: 60 },
        { bankQuestionId: "s2", weight: 40 },
      ],
    });
  });
});

describe("saveSprintWizardWeights", () => {
  const PERIOD = ID(9);
  const input = {
    typeWeights: [
      { evaluationType: "self", weight: 20 },
      { evaluationType: "teammate", weight: 80 },
    ],
    questionWeights: [
      { bankQuestionId: ID(1), weight: 60 },
      { bankQuestionId: ID(2), weight: 40 },
      { bankQuestionId: ID(3), weight: 100 },
    ],
  };
  function deps(overrides: Partial<SaveSprintWizardWeightsDeps> = {}): SaveSprintWizardWeightsDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const })),
      readPeriod: vi.fn(async () => ({
        status: "draft",
        questions: [
          { id: "pq1", bankQuestionId: ID(1) },
          { id: "pq2", bankQuestionId: ID(2) },
          { id: "pq9", bankQuestionId: null },
        ],
      })),
      writeQuestionWeights: vi.fn(async () => {}),
      writeTypeWeights: vi.fn(async () => {}),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("writes weights onto the period's question copies, then the type weights", async () => {
    const d = deps();
    expect(await saveSprintWizardWeights(PERIOD, input, d)).toEqual({ ok: true, data: undefined });
    // ID(3) has no copy in the period: skipped.
    expect(d.writeQuestionWeights).toHaveBeenCalledWith([
      { id: "pq1", weight: 60 },
      { id: "pq2", weight: 40 },
    ]);
    expect(d.writeTypeWeights).toHaveBeenCalledWith(PERIOD, input.typeWeights);
  });

  it("checks the permission before anything else", async () => {
    const d = deps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });
    expect(await saveSprintWizardWeights(PERIOD, input, d)).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.readPeriod).not.toHaveBeenCalled();
  });

  it("refuses a total other than 100 with the same message as the screen", async () => {
    const d = deps();
    const result = await saveSprintWizardWeights(
      PERIOD,
      { ...input, typeWeights: [{ evaluationType: "self", weight: 20 }] },
      d,
    );
    expect(result).toEqual({ ok: false, message: "Ağırlıkların toplamı %100 olmalıdır (şu an %20)." });
    expect(d.writeTypeWeights).not.toHaveBeenCalled();
  });

  it("writes nothing into a period that is not a draft any more", async () => {
    const d = deps({ readPeriod: vi.fn(async () => ({ status: "active", questions: [] })) });
    expect(await saveSprintWizardWeights(PERIOD, input, d)).toEqual({ ok: false, message: "Puan ağırlıkları kaydedilemedi." });
    expect(d.writeQuestionWeights).not.toHaveBeenCalled();
  });

  it("logs a database error and returns a plain message", async () => {
    const d = deps({ writeTypeWeights: vi.fn(async () => Promise.reject(new Error("db"))) });
    expect(await saveSprintWizardWeights(PERIOD, input, d)).toEqual({ ok: false, message: "Puan ağırlıkları kaydedilemedi." });
    expect(d.logError).toHaveBeenCalled();
  });

  it("allows no type weights (no scored type selected)", async () => {
    const d = deps();
    expect(await saveSprintWizardWeights(PERIOD, { typeWeights: [], questionWeights: [] }, d)).toEqual({
      ok: true,
      data: undefined,
    });
    expect(d.writeTypeWeights).not.toHaveBeenCalled();
    expect(d.writeQuestionWeights).not.toHaveBeenCalled();
  });
});
