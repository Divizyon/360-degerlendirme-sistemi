import { describe, expect, it } from "vitest";

import {
  BANK_MESSAGES,
  bankFilterQuery,
  bankQuestionFormSchema,
  buildStoredOptions,
  parseBankFilter,
  parseStoredOptions,
  updateBankQuestionSchema,
} from "./schemas";

const COMPETENCY_ID = "11111111-1111-4111-8111-111111111111";
const QUESTION_ID = "22222222-2222-4222-8222-222222222222";

function issues(input: unknown) {
  const result = bankQuestionFormSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

describe("parseBankFilter", () => {
  it("reads competency and type from the URL", () => {
    expect(parseBankFilter({ yetkinlik: COMPETENCY_ID, tur: "scale" })).toEqual({
      competencyId: COMPETENCY_ID,
      questionType: "scale",
    });
  });

  it("ignores missing, repeated and invalid values", () => {
    expect(parseBankFilter({})).toEqual({ competencyId: null, questionType: null });
    expect(parseBankFilter({ yetkinlik: "abc", tur: "essay" })).toEqual({
      competencyId: null,
      questionType: null,
    });
    expect(parseBankFilter({ yetkinlik: [COMPETENCY_ID, COMPETENCY_ID], tur: ["scale"] })).toEqual({
      competencyId: null,
      questionType: null,
    });
  });

  it("round-trips with bankFilterQuery", () => {
    const filter = { competencyId: COMPETENCY_ID, questionType: "open_ended" as const };
    const query = bankFilterQuery(filter);
    expect(parseBankFilter(Object.fromEntries(new URLSearchParams(query)))).toEqual(filter);
    expect(bankFilterQuery({ competencyId: null, questionType: null })).toBe("");
  });
});

describe("bankQuestionFormSchema", () => {
  const valid = {
    body: "  Ekip   arkadaşlarına yardım eder.  ",
    questionType: "scale",
    competencyId: COMPETENCY_ID,
  };

  it("cleans the text and drops options for non multiple choice types", () => {
    expect(bankQuestionFormSchema.parse({ ...valid, options: [{ label: "x" }] })).toEqual({
      body: "Ekip arkadaşlarına yardım eder.",
      questionType: "scale",
      competencyId: COMPETENCY_ID,
      options: [],
    });
  });

  it("requires text, type and competency", () => {
    expect(issues({ body: "   ", questionType: "", competencyId: "" })).toEqual([
      { path: "body", message: BANK_MESSAGES.bodyRequired },
      { path: "questionType", message: BANK_MESSAGES.typeRequired },
      { path: "competencyId", message: BANK_MESSAGES.competencyRequired },
    ]);
    expect(issues({ ...valid, competencyId: "not-a-uuid" })).toEqual([
      { path: "competencyId", message: BANK_MESSAGES.competencyInvalid },
    ]);
  });

  it("does not offer true_false in the form", () => {
    expect(issues({ ...valid, questionType: "true_false" })).toEqual([
      { path: "questionType", message: BANK_MESSAGES.typeRequired },
    ]);
  });

  it("keeps cleaned multiple choice options", () => {
    const result = bankQuestionFormSchema.parse({
      ...valid,
      questionType: "multiple_choice",
      options: [{ label: " Her  zaman " }, { label: "Bazen" }],
    });
    expect(result.options).toEqual(["Her zaman", "Bazen"]);
  });

  it("checks multiple choice options", () => {
    const multipleChoice = { ...valid, questionType: "multiple_choice" };
    expect(issues({ ...multipleChoice, options: [{ label: "Bazen" }] })).toEqual([
      { path: "options", message: BANK_MESSAGES.optionsTooFew },
    ]);
    expect(
      issues({
        ...multipleChoice,
        options: [
          { label: "Bazen" },
          { label: " bazen" },
          { label: "" },
          { label: "değerlendiremiyorum" },
          { label: "Her zaman" },
        ],
      }),
    ).toEqual([
      { path: "options.1.label", message: BANK_MESSAGES.optionDuplicate },
      { path: "options.2.label", message: BANK_MESSAGES.optionEmpty },
      { path: "options.3.label", message: BANK_MESSAGES.optionReserved },
    ]);
  });
});

describe("updateBankQuestionSchema", () => {
  it("adds the question id to the form values", () => {
    expect(
      updateBankQuestionSchema.parse({
        id: QUESTION_ID,
        body: "Soru",
        questionType: "open_ended",
        competencyId: COMPETENCY_ID,
      }),
    ).toEqual({
      id: QUESTION_ID,
      body: "Soru",
      questionType: "open_ended",
      competencyId: COMPETENCY_ID,
      options: [],
    });
  });

  it("rejects a missing or invalid id", () => {
    const result = updateBankQuestionSchema.safeParse({
      id: "x",
      body: "Soru",
      questionType: "open_ended",
      competencyId: COMPETENCY_ID,
    });
    expect(result.success).toBe(false);
  });
});

describe("parseStoredOptions", () => {
  it("reads labels and scores, skipping broken entries", () => {
    expect(
      parseStoredOptions([
        { label: "Her zaman", score: 5 },
        { label: "Bazen" },
        { score: 2 },
        "text",
      ]),
    ).toEqual([
      { label: "Her zaman", score: 5 },
      { label: "Bazen", score: null },
    ]);
  });

  it("returns an empty list for anything but an array", () => {
    expect(parseStoredOptions(null)).toEqual([]);
    expect(parseStoredOptions({ label: "x" })).toEqual([]);
  });
});

describe("buildStoredOptions", () => {
  const previous = [
    { label: "Her zaman", score: 5 },
    { label: "Bazen", score: 3 },
  ];

  it("keeps the score of a kept option and leaves new ones without", () => {
    expect(buildStoredOptions("multiple_choice", ["her  zaman", "Hiç"], previous)).toEqual([
      { label: "her  zaman", score: 5 },
      { label: "Hiç", score: null },
    ]);
  });

  it("saves no options for other types", () => {
    expect(buildStoredOptions("scale", ["a", "b"], previous)).toEqual([]);
  });
});
