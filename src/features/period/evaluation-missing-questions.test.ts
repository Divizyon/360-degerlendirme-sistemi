import { describe, expect, it } from "vitest";

import {
  buildAnswersSchema,
  missingQuestionsMessage,
  REQUIRED_MESSAGE,
  TEXT_MAX_LENGTH,
  TEXT_MAX_MESSAGE,
} from "./evaluation-answer-schemas";
import type { EvaluationQuestion, FormAnswers } from "./evaluation-form-types";
import { missingQuestionIds } from "./evaluation-missing-questions";

const questions: EvaluationQuestion[] = [
  { id: "q-1", position: 1, question_type: "scale", body: "Soru 1", options: [] },
  { id: "q-2", position: 2, question_type: "open_ended", body: "Soru 2", options: [] },
  {
    id: "q-3",
    position: 3,
    question_type: "true_false",
    body: "Soru 3",
    options: [
      { id: "opt-true", label: "Doğru", position: 1, score: 5, next_question_id: null, ends_form: false },
      { id: "opt-false", label: "Yanlış", position: 2, score: 1, next_question_id: null, ends_form: false },
    ],
  },
  { id: "q-4", position: 4, question_type: "scale", body: "Soru 4", options: [] },
];

/** Runs the real form schema and returns each question's first error message. */
function errorsFor(answers: FormAnswers): (questionId: string) => string | undefined {
  const result = buildAnswersSchema(questions).safeParse(answers);
  const messages: Record<string, string> = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const id = String(issue.path[0] ?? "");
      messages[id] ??= issue.message;
    }
  }
  return (id) => messages[id];
}

describe("missingQuestionIds", () => {
  it("AC1: lists every unanswered required question, in the order shown", () => {
    expect(missingQuestionIds(questions, errorsFor({}))).toEqual(["q-1", "q-3", "q-4"]);
  });

  it("AC2: the first id is the first missing question on the screen", () => {
    const ids = missingQuestionIds(questions, errorsFor({ "q-1": { kind: "score", value: 4 } }));
    expect(ids[0]).toBe("q-3");
  });

  it("AC3: an answered question or 'Değerlendiremiyorum' is no longer missing", () => {
    const ids = missingQuestionIds(
      questions,
      errorsFor({
        "q-1": { kind: "score", value: 3 },
        "q-3": { kind: "cannotEvaluate" },
      }),
    );
    expect(ids).toEqual(["q-4"]);
  });

  it("AC4: an empty optional open ended question is not missing", () => {
    const ids = missingQuestionIds(questions, errorsFor({}));
    expect(ids).not.toContain("q-2");
  });

  it("does not count other errors, such as text that is too long, as missing", () => {
    const ids = missingQuestionIds(questions, (id) =>
      id === "q-2" ? TEXT_MAX_MESSAGE : id === "q-4" ? REQUIRED_MESSAGE : undefined,
    );
    expect(ids).toEqual(["q-4"]);
    expect(
      missingQuestionIds(
        questions,
        errorsFor({ "q-2": { kind: "text", text: "a".repeat(TEXT_MAX_LENGTH + 1) } }),
      ),
    ).not.toContain("q-2");
  });

  it("returns nothing when there is no error", () => {
    expect(missingQuestionIds(questions, () => undefined)).toEqual([]);
  });
});

describe("missingQuestionsMessage", () => {
  it("AC2: says how many required questions are missing and what to do", () => {
    expect(missingQuestionsMessage(1)).toBe(
      "1 zorunlu soru yanıtlanmadı. İşaretli soruyu yanıtla ya da “Değerlendiremiyorum” seç.",
    );
    expect(missingQuestionsMessage(3)).toBe(
      "3 zorunlu soru yanıtlanmadı. İşaretli soruları yanıtla ya da “Değerlendiremiyorum” seç.",
    );
  });
});
