import { describe, expect, it } from "vitest";

import {
  BANK_MESSAGES,
  bankFilterQuery,
  bankQuestionFormSchema,
  buildStoredOptions,
  EMPTY_BANK_FILTER,
  isFiltered,
  parseBankFilter,
  parseStoredOptions,
  readBehaviorLevels,
  readRelations,
  setArchivedSchema,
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
  it("reads competency, type and relation from the URL", () => {
    expect(parseBankFilter({ yetkinlik: COMPETENCY_ID, tur: "scale", iliski: "member_to_mentor" })).toEqual({
      competencyId: COMPETENCY_ID,
      questionType: "scale",
      relation: "member_to_mentor",
      status: "active",
    });
  });

  it("reads the archive view only from durum=arsiv", () => {
    expect(parseBankFilter({ durum: "arsiv" }).status).toBe("archived");
    expect(parseBankFilter({ durum: "archived" }).status).toBe("active");
    expect(parseBankFilter({ durum: ["arsiv", "arsiv"] }).status).toBe("active");
  });

  it("ignores missing, repeated and invalid values", () => {
    const empty = { competencyId: null, questionType: null, relation: null, status: "active" };
    expect(parseBankFilter({})).toEqual(empty);
    expect(parseBankFilter({ yetkinlik: "abc", tur: "essay", iliski: "peer" })).toEqual(empty);
    expect(
      parseBankFilter({ yetkinlik: [COMPETENCY_ID, COMPETENCY_ID], tur: ["scale"], iliski: ["self"] }),
    ).toEqual(empty);
  });

  it("round-trips with bankFilterQuery", () => {
    const filter = {
      competencyId: COMPETENCY_ID,
      questionType: "open_ended" as const,
      relation: "self" as const,
      status: "archived" as const,
    };
    const query = bankFilterQuery(filter);
    expect(parseBankFilter(Object.fromEntries(new URLSearchParams(query)))).toEqual(filter);
    expect(bankFilterQuery(EMPTY_BANK_FILTER)).toBe("");
    expect(bankFilterQuery({ ...EMPTY_BANK_FILTER, status: "archived" })).toBe("?durum=arsiv");
  });

  it("tells whether any filter is set, not counting the status", () => {
    expect(isFiltered(EMPTY_BANK_FILTER)).toBe(false);
    expect(isFiltered({ ...EMPTY_BANK_FILTER, status: "archived" })).toBe(false);
    expect(isFiltered({ ...EMPTY_BANK_FILTER, relation: "self" })).toBe(true);
  });
});

describe("readRelations", () => {
  it("keeps known values in the fixed AC2 order", () => {
    expect(readRelations(["member_to_program_team", "future_value", "self", "teammate"])).toEqual([
      "self",
      "teammate",
      "member_to_program_team",
    ]);
  });
});

describe("bankQuestionFormSchema", () => {
  const valid = {
    body: "  Ekip   arkadaşlarına yardım eder.  ",
    questionType: "scale",
    competencyId: COMPETENCY_ID,
    relations: ["mentor", "self", "self"],
  };

  it("cleans the text, orders relations and drops options for non multiple choice types", () => {
    expect(bankQuestionFormSchema.parse({ ...valid, options: [{ label: "x" }] })).toEqual({
      body: "Ekip arkadaşlarına yardım eder.",
      questionType: "scale",
      competencyId: COMPETENCY_ID,
      relations: ["self", "mentor"],
      options: [],
      commentKind: null,
    });
  });

  it("keeps a comment kind only on open-ended questions (UI 13)", () => {
    const openEnded = { ...valid, questionType: "open_ended" };
    expect(bankQuestionFormSchema.parse({ ...openEnded, commentKind: "strength" }).commentKind).toBe("strength");
    expect(bankQuestionFormSchema.parse({ ...openEnded, commentKind: "improvement" }).commentKind).toBe("improvement");
    expect(bankQuestionFormSchema.parse({ ...openEnded, commentKind: "unspecified" }).commentKind).toBeNull();
    expect(bankQuestionFormSchema.parse(openEnded).commentKind).toBeNull();
    // The database refuses a kind on other types (23514), so it is dropped here.
    expect(bankQuestionFormSchema.parse({ ...valid, commentKind: "strength" }).commentKind).toBeNull();
    expect(bankQuestionFormSchema.safeParse({ ...openEnded, commentKind: "other" }).success).toBe(false);
  });

  it("requires text, type, competency and at least one relation", () => {
    expect(issues({ body: "   ", questionType: "", competencyId: "", relations: [] })).toEqual([
      { path: "body", message: BANK_MESSAGES.bodyRequired },
      { path: "questionType", message: BANK_MESSAGES.typeRequired },
      { path: "competencyId", message: BANK_MESSAGES.competencyRequired },
      { path: "relations", message: BANK_MESSAGES.relationRequired },
    ]);
    expect(issues({ ...valid, competencyId: "not-a-uuid" })).toEqual([
      { path: "competencyId", message: BANK_MESSAGES.competencyInvalid },
    ]);
    expect(issues({ ...valid, relations: ["peer"] })).toEqual([
      { path: "relations.0", message: BANK_MESSAGES.relationInvalid },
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

  it("checks multiple choice options with the US 1.2.1 rules", () => {
    const multipleChoice = { ...valid, questionType: "multiple_choice" };
    expect(issues({ ...multipleChoice, options: [{ label: "Bazen" }] })).toEqual([
      { path: "options", message: "En az 2 farklı seçenek olmalıdır." },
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
      { path: "options.1.label", message: "Bu seçenek zaten var." },
      { path: "options.2.label", message: "Seçenek boş olamaz." },
      { path: "options.3.label", message: '"Değerlendiremiyorum" seçeneği sistem tarafından eklenir.' },
    ]);
  });
});

describe("updateBankQuestionSchema", () => {
  const values = {
    body: "Soru",
    questionType: "open_ended",
    competencyId: COMPETENCY_ID,
    relations: ["teammate"],
  };

  it("adds the question id to the form values", () => {
    expect(updateBankQuestionSchema.parse({ id: QUESTION_ID, ...values })).toEqual({
      id: QUESTION_ID,
      body: "Soru",
      questionType: "open_ended",
      competencyId: COMPETENCY_ID,
      relations: ["teammate"],
      options: [],
      commentKind: null,
    });
  });

  it("rejects a missing or invalid id", () => {
    expect(updateBankQuestionSchema.safeParse({ id: "x", ...values }).success).toBe(false);
    expect(updateBankQuestionSchema.safeParse(values).success).toBe(false);
  });
});

describe("setArchivedSchema", () => {
  it("needs a question id and a yes/no value", () => {
    expect(setArchivedSchema.parse({ id: QUESTION_ID, archived: true })).toEqual({
      id: QUESTION_ID,
      archived: true,
    });
    expect(setArchivedSchema.safeParse({ id: "x", archived: true }).success).toBe(false);
    expect(setArchivedSchema.safeParse({ id: QUESTION_ID, archived: "true" }).success).toBe(false);
  });
});

describe("parseStoredOptions", () => {
  it("reads labels and scores, skipping broken entries", () => {
    expect(
      parseStoredOptions([{ label: "Her zaman", score: 5 }, { label: "Bazen" }, { score: 2 }, 7, null, ["x"]]),
    ).toEqual([
      { label: "Her zaman", score: 5 },
      { label: "Bazen", score: null },
    ]);
    // The object shape is read as before (its label is not trimmed).
    expect(parseStoredOptions([{ label: " Sık sık ", score: 3 }])).toEqual([{ label: " Sık sık ", score: 3 }]);
  });

  it("reads plain strings (older rows, the test seed) as options without a score (064)", () => {
    expect(parseStoredOptions(["Nadiren", "Bazen", "Sık sık"])).toEqual([
      { label: "Nadiren", score: null },
      { label: "Bazen", score: null },
      { label: "Sık sık", score: null },
    ]);
  });

  it("reads a mixed list in order, trims strings and skips empty ones (064)", () => {
    expect(parseStoredOptions(["  Nadiren ", { label: "Bazen", score: 2 }, "", "   ", "Sık sık"])).toEqual([
      { label: "Nadiren", score: null },
      { label: "Bazen", score: 2 },
      { label: "Sık sık", score: null },
    ]);
  });

  it("never turns plain strings into a scale's behavior definitions (they have no score)", () => {
    expect(readBehaviorLevels(["1", "2", "3", "4", "5"])).toBeNull();
  });

  it("returns an empty list for anything but an array", () => {
    expect(parseStoredOptions(null)).toEqual([]);
    expect(parseStoredOptions({ label: "x" })).toEqual([]);
  });
});

describe("readBehaviorLevels", () => {
  const levels = [5, 4, 3, 2, 1].map((score) => ({ label: `Seviye  ${score} `, score }));

  it("reads one cleaned behavior definition for each score 1–5, in score order", () => {
    expect(readBehaviorLevels(levels)).toEqual(
      [1, 2, 3, 4, 5].map((score) => ({ label: `Seviye ${score}`, score })),
    );
  });

  it("returns null for a missing, repeated, blank or extra level", () => {
    expect(readBehaviorLevels([])).toBeNull();
    expect(readBehaviorLevels(levels.slice(1))).toBeNull();
    expect(readBehaviorLevels([...levels.slice(1), { label: "Tekrar", score: 4 }])).toBeNull();
    expect(readBehaviorLevels([...levels.slice(1), { label: "  ", score: 5 }])).toBeNull();
    expect(readBehaviorLevels([...levels, { label: "Fazla", score: 6 }])).toBeNull();
    expect(readBehaviorLevels(null)).toBeNull();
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

  it("keeps the behavior definitions of a scale question (US 1.2.5)", () => {
    const behaviors = [1, 2, 3, 4, 5].map((score) => ({ label: `Davranış ${score}`, score }));
    expect(buildStoredOptions("scale", [], behaviors)).toEqual(behaviors);
    expect(buildStoredOptions("open_ended", [], behaviors)).toEqual([]);
  });

  it("drops a half-filled set of behavior definitions on a scale question", () => {
    const partial = [1, 2, 3].map((score) => ({ label: `Davranış ${score}`, score }));
    expect(buildStoredOptions("scale", [], partial)).toEqual([]);
  });
});
