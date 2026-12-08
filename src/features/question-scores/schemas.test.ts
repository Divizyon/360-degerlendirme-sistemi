import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  DEFAULT_QUESTION_WEIGHT,
  isScoredQuestionType,
  QUESTION_SCORE_MESSAGES as MESSAGES,
  questionScoringSchema,
  SCALE_LEVELS,
  SCORE_MAX,
  SCORE_MIN,
} from "./schemas";

const OPTION_A = "0a7e0000-0000-4000-8000-000000000001";
const OPTION_B = "0a7e0000-0000-4000-8000-000000000002";

function multipleChoice(scores: unknown[], weight: unknown = 1) {
  const ids = [OPTION_A, OPTION_B];
  return {
    questionType: "multiple_choice",
    weight,
    options: scores.map((score, index) => ({ optionId: ids[index], score })),
  };
}

function messagesOf(input: unknown): string[] {
  const result = questionScoringSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.message);
}

function issuePaths(input: unknown): string[] {
  const result = questionScoringSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join("."));
}

describe("isScoredQuestionType (AC3)", () => {
  it("scores scale and multiple choice questions", () => {
    expect(isScoredQuestionType("scale")).toBe(true);
    expect(isScoredQuestionType("multiple_choice")).toBe(true);
  });

  it("does not score open ended questions", () => {
    expect(isScoredQuestionType("open_ended")).toBe(false);
  });
});

describe("questionScoringSchema: weight (AC6)", () => {
  it("no weight means equal weight (1) for every question", () => {
    expect(questionScoringSchema.parse({ questionType: "scale" }).weight).toBe(1);
    expect(questionScoringSchema.parse(multipleChoice([3], "")).weight).toBe(1);
  });
});

describe("questionScoringSchema: scale (AC1, AC6)", () => {
  it("scores are 1–5", () => {
    expect([SCORE_MIN, SCORE_MAX]).toEqual([1, 5]);
  });

  it("accepts a weight; levels 1–5 without descriptions; no option scores", () => {
    expect(questionScoringSchema.parse({ questionType: "scale", weight: 2 })).toEqual({
      questionType: "scale",
      weight: 2,
      levelDescriptions: SCALE_LEVELS.map((score) => ({ score, description: null })),
      optionScores: [],
    });
  });

  it("ignores the empty options list the form sends for scale", () => {
    const result = questionScoringSchema.parse({ questionType: "scale", weight: "1", options: [] });
    expect(result.optionScores).toEqual([]);
  });

  it("keeps an optional behaviour description for each level (AC1)", () => {
    const result = questionScoringSchema.parse({
      questionType: "scale",
      weight: 1,
      levelDescriptions: ["  Hiç   göstermez ", "", null, undefined, "Her zaman örnek olur"],
    });
    expect(result.levelDescriptions).toEqual([
      { score: 1, description: "Hiç göstermez" },
      { score: 2, description: null },
      { score: 3, description: null },
      { score: 4, description: null },
      { score: 5, description: "Her zaman örnek olur" },
    ]);
  });

  it("fills missing levels with no description", () => {
    const result = questionScoringSchema.parse({
      questionType: "scale",
      weight: 1,
      levelDescriptions: ["Başlangıç"],
    });
    expect(result.levelDescriptions.map((level) => level.description)).toEqual([
      "Başlangıç",
      null,
      null,
      null,
      null,
    ]);
  });

  it("rejects more than five levels", () => {
    expect(
      messagesOf({ questionType: "scale", weight: 1, levelDescriptions: ["a", "b", "c", "d", "e", "f"] }),
    ).toEqual([MESSAGES.levelsTooMany]);
  });

  it("rejects a description that is not text", () => {
    expect(messagesOf({ questionType: "scale", weight: 1, levelDescriptions: [5] })).toEqual([
      MESSAGES.descriptionInvalid,
    ]);
  });

  it.each([undefined, null, "", "   "])("uses the default weight 1 for %j", (weight) => {
    expect(questionScoringSchema.parse({ questionType: "scale", weight }).weight).toBe(
      DEFAULT_QUESTION_WEIGHT,
    );
    expect(DEFAULT_QUESTION_WEIGHT).toBe(1);
  });

  it.each([
    ["2", 2],
    [" 3 ", 3],
    ["1,5", 1.5],
    ["0.5", 0.5],
    [0.01, 0.01],
  ])("reads weight %j as %j", (weight, expected) => {
    expect(questionScoringSchema.parse({ questionType: "scale", weight }).weight).toBe(expected);
  });

  it.each([0, "0", -1, "-0,5"])("rejects weight %j (must be greater than 0)", (weight) => {
    expect(messagesOf({ questionType: "scale", weight })).toEqual([MESSAGES.weightPositive]);
  });

  it.each(["abc", "1,5,2", Number.NaN, Number.POSITIVE_INFINITY, true])(
    "rejects weight %j (not a number)",
    (weight) => {
      expect(messagesOf({ questionType: "scale", weight })).toEqual([MESSAGES.weightInvalid]);
    },
  );
});

describe("questionScoringSchema: multiple choice (AC2, AC6)", () => {
  it("accepts scores at the limits", () => {
    expect(questionScoringSchema.parse(multipleChoice([1, 5], "1,5"))).toEqual({
      questionType: "multiple_choice",
      weight: 1.5,
      levelDescriptions: [],
      optionScores: [
        { optionId: OPTION_A, score: 1 },
        { optionId: OPTION_B, score: 5 },
      ],
    });
  });

  it("reads scores typed into the form", () => {
    expect(questionScoringSchema.parse(multipleChoice(["2", " 4 "])).optionScores).toEqual([
      { optionId: OPTION_A, score: 2 },
      { optionId: OPTION_B, score: 4 },
    ]);
  });

  it.each([0, 6, -1, "6"])("rejects score %j (outside 1–5)", (score) => {
    expect(messagesOf(multipleChoice([score, 3]))).toEqual([MESSAGES.scoreRange]);
    expect(issuePaths(multipleChoice([score, 3]))).toEqual(["options.0.score"]);
  });

  it.each([2.5, "3,5", "abc", Number.NaN])("rejects score %j (not a whole number)", (score) => {
    expect(messagesOf(multipleChoice([3, score]))).toEqual([MESSAGES.scoreInvalid]);
    expect(issuePaths(multipleChoice([3, score]))).toEqual(["options.1.score"]);
  });

  it.each([undefined, null, "", "  "])(
    "saves a missing score (%j) as null in a draft period",
    (score) => {
      expect(questionScoringSchema.parse(multipleChoice([score, 3])).optionScores).toEqual([
        { optionId: OPTION_A, score: null },
        { optionId: OPTION_B, score: 3 },
      ]);
    },
  );

  it("treats an option sent without a score as missing", () => {
    const input = { questionType: "multiple_choice", options: [{ optionId: OPTION_A }] };
    expect(questionScoringSchema.parse(input).optionScores).toEqual([
      { optionId: OPTION_A, score: null },
    ]);
  });

  it("needs the saved options", () => {
    expect(messagesOf({ questionType: "multiple_choice", weight: 1, options: [] })).toEqual([
      MESSAGES.optionsRequired,
    ]);
    expect(messagesOf({ questionType: "multiple_choice", weight: 1 })).toEqual([
      MESSAGES.optionsRequired,
    ]);
  });

  it("rejects an option that is not a saved option id", () => {
    const input = { questionType: "multiple_choice", weight: 1, options: [{ optionId: "x", score: 3 }] };
    expect(messagesOf(input)).toEqual([MESSAGES.optionInvalid]);
  });

  it("rejects the same option twice", () => {
    const input = {
      questionType: "multiple_choice",
      weight: 1,
      options: [
        { optionId: OPTION_A, score: 3 },
        { optionId: OPTION_A, score: 4 },
      ],
    };
    expect(messagesOf(input)).toEqual([MESSAGES.optionDuplicate]);
    expect(issuePaths(input)).toEqual(["options.1.optionId"]);
  });

  it("rejects a weight of 0 for multiple choice too", () => {
    expect(messagesOf(multipleChoice([3, 4], 0))).toEqual([MESSAGES.weightPositive]);
  });
});

describe("questionScoringSchema: open ended (AC3)", () => {
  it("has no weight and no scores", () => {
    expect(questionScoringSchema.parse({ questionType: "open_ended" })).toEqual({
      questionType: "open_ended",
      weight: null,
      levelDescriptions: [],
      optionScores: [],
    });
  });

  it("ignores a weight or options sent for an open ended question", () => {
    const result = questionScoringSchema.parse({
      questionType: "open_ended",
      weight: 3,
      options: [{ optionId: OPTION_A, score: 5 }],
    });
    expect(result.weight).toBeNull();
    expect(result.optionScores).toEqual([]);
  });
});

describe("questionScoringSchema: question type", () => {
  it.each(["", "true_false", "unknown", undefined])("rejects question type %j", (questionType) => {
    expect(messagesOf({ questionType, weight: 1 })).toEqual([MESSAGES.typeInvalid]);
  });

  it("messages are written in the schema, in Turkish", () => {
    const result = questionScoringSchema.safeParse(multipleChoice([7, 3], 0));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(z.flattenError(result.error).fieldErrors).toEqual({
        weight: [MESSAGES.weightPositive],
        options: [MESSAGES.scoreRange],
      });
    }
  });
});
