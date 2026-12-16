import { describe, expect, it } from "vitest";

import {
  duplicateQuestion,
  emptyQuestion,
  FIELD_MESSAGES,
  type QuestionInput,
  type QuestionPayload,
  questionSetSchema,
  toQuestionInput,
} from "./schemas";

const scored: QuestionInput = {
  section: " Teknik ",
  body: "Git kullanırım",
  kind: "single_scored",
  options: [
    { label: "Hiç", score: "1" },
    { label: "Çok", score: "4,5" },
  ],
};

function question(overrides: Partial<QuestionInput>): QuestionInput {
  return { ...scored, ...overrides };
}

const labels = (...names: string[]) => names.map((label) => ({ label, score: "" }));

/** "questions.0.body" → message */
function issues(...questions: QuestionInput[]): Record<string, string> {
  const result = questionSetSchema.safeParse({ questions });
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((item) => [item.path.join("."), item.message]));
}

describe("questionSetSchema", () => {
  it("turns each answer kind into the database form", () => {
    const result = questionSetSchema.parse({
      questions: [
        scored,
        question({ body: "Rolün", kind: "single", options: labels("A", "B") }),
        question({ body: "Araçlar", kind: "multiple", options: labels("A", "B") }),
        question({ body: "Not", kind: "open_ended" }),
      ],
    });

    expect(result).toEqual([
      {
        section: "Teknik",
        body: "Git kullanırım",
        question_type: "multiple_choice",
        allow_multiple: false,
        is_scored: true,
        options: [
          { label: "Hiç", score: 1 },
          { label: "Çok", score: 4.5 },
        ],
      },
      expect.objectContaining({ allow_multiple: false, is_scored: false, options: [{ label: "A", score: null }, { label: "B", score: null }] }),
      expect.objectContaining({ allow_multiple: true, is_scored: false }),
      expect.objectContaining({ question_type: "open_ended", allow_multiple: false, is_scored: false, options: [] }),
    ]);
  });

  it("drops scores typed before the kind was changed to one without scores", () => {
    const [payload] = questionSetSchema.parse({ questions: [question({ kind: "single" })] });
    expect(payload.options.map((option) => option.score)).toEqual([null, null]);
  });

  it("needs a question, a section and a text", () => {
    expect(issues()).toEqual({ questions: FIELD_MESSAGES.noQuestions });
    expect(issues(question({ section: " ", body: " " }))).toEqual({
      "questions.0.section": FIELD_MESSAGES.section,
      "questions.0.body": FIELD_MESSAGES.body,
    });
  });

  it("shows empty texts and option problems together", () => {
    expect(issues(emptyQuestion())).toMatchObject({
      "questions.0.body": FIELD_MESSAGES.body,
      "questions.0.options.0.label": FIELD_MESSAGES.option,
      "questions.0.options.1.score": FIELD_MESSAGES.score,
    });
  });

  it("refuses texts the import could not tell apart (case, spaces, the e-mail column)", () => {
    expect(issues(scored, question({ body: "git  KULLANIRIM" }))).toEqual({
      "questions.1.body": FIELD_MESSAGES.bodyDuplicate,
    });
    expect(issues(question({ body: "e-posta" }))).toEqual({
      "questions.0.body": FIELD_MESSAGES.bodyDuplicate,
    });
  });

  it.each(["", "0", "5,01", "6", "3,555", "dört"])("refuses the score %j", (score) => {
    expect(issues(question({ options: [{ label: "Hiç", score }, { label: "Çok", score: "5" }] }))).toEqual({
      "questions.0.options.0.score": FIELD_MESSAGES.score,
    });
  });

  it("checks the options", () => {
    const single = (...names: string[]) => issues(question({ kind: "single", options: labels(...names) }));
    expect(single("A")).toEqual({ "questions.0.options": FIELD_MESSAGES.optionsTooFew });
    expect(single("Evet", "evet")).toEqual({ "questions.0.options.1.label": FIELD_MESSAGES.optionDuplicate });
    expect(single("A", "değerlendiremiyorum")).toEqual({
      "questions.0.options.1.label": FIELD_MESSAGES.optionReserved,
    });
  });

  it("refuses a comma in a multiple choice option only when it can be confused with others", () => {
    const multiple = (...names: string[]) => issues(question({ kind: "multiple", options: labels(...names) }));
    expect(multiple("Evet, bazen", "Hayır")).toEqual({});
    expect(multiple("HTML", "CSS", "HTML, CSS")).toEqual({
      "questions.0.options.2.label": FIELD_MESSAGES.optionAmbiguous,
    });
  });
});

describe("form helpers", () => {
  it("reads a saved question back into the same payload", () => {
    const saved: QuestionPayload[] = questionSetSchema.parse({
      questions: [
        scored,
        question({ body: "Araçlar", kind: "multiple", options: labels("A", "B") }),
        question({ body: "Not", kind: "open_ended" }),
      ],
    });
    expect(questionSetSchema.parse({ questions: saved.map(toQuestionInput) })).toEqual(saved);
  });

  it("duplicates everything but the text, without sharing the options", () => {
    const copy = duplicateQuestion(scored);
    expect(copy).toEqual({ ...scored, body: "" });
    expect(copy.options[0]).not.toBe(scored.options[0]);
  });
});
