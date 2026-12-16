import { describe, expect, it } from "vitest";

import type {
  FormOptionRow,
  FormQuestionRow,
  FormResponseRow,
} from "@/features/period/evaluation-form-data";

import { computeAssignmentProgress } from "./assignment-progress";

function question(
  id: string,
  position: number,
  overrides: Partial<FormQuestionRow> = {},
): FormQuestionRow {
  return {
    id,
    body: `Soru ${id}`,
    position,
    question_type: "scale",
    rater_types: ["self", "teammate"],
    ...overrides,
  };
}

function scaleOptions(questionId: string): FormOptionRow[] {
  return [1, 2, 3, 4, 5].map((score) => ({
    id: `${questionId}-o${score}`,
    period_question_id: questionId,
    label: String(score),
    position: score,
    score,
    next_question_id: null,
    ends_form: false,
  }));
}

function scoreAnswer(questionId: string, score: number): FormResponseRow {
  return {
    period_question_id: questionId,
    option_id: `${questionId}-o${score}`,
    text_answer: null,
    cannot_evaluate: false,
  };
}

describe("computeAssignmentProgress", () => {
  const questions = [question("q1", 1), question("q2", 2), question("q3", 3)];
  const options = questions.flatMap((q) => scaleOptions(q.id));

  it("counts answered questions out of the rater's questions (AC3)", () => {
    expect(
      computeAssignmentProgress("self", questions, options, [scoreAnswer("q1", 4), scoreAnswer("q3", 2)]),
    ).toEqual({ answered: 2, total: 3 });
  });

  it("counts only questions asked in the task's relation", () => {
    const rows = [...questions, question("q4", 4, { rater_types: ["mentor"] })];
    expect(computeAssignmentProgress("self", rows, options, [])).toEqual({ answered: 0, total: 3 });
    expect(computeAssignmentProgress("mentor", rows, options, [])).toEqual({ answered: 0, total: 1 });
  });

  it("counts 'Değerlendiremiyorum' and open-ended text as answered", () => {
    const rows = [question("q1", 1), question("q2", 2, { question_type: "open_ended" })];
    const responses: FormResponseRow[] = [
      { period_question_id: "q1", option_id: null, text_answer: null, cannot_evaluate: true },
      { period_question_id: "q2", option_id: null, text_answer: "Güzel", cannot_evaluate: false },
    ];
    expect(computeAssignmentProgress("self", rows, scaleOptions("q1"), responses)).toEqual({
      answered: 2,
      total: 2,
    });
  });

  it("ignores answers to questions that are not in the form", () => {
    expect(
      computeAssignmentProgress("self", questions, options, [scoreAnswer("other", 3)]),
    ).toEqual({ answered: 0, total: 3 });
  });

  it("leaves questions skipped by the answer routing out of the total (US 4.3.1)", () => {
    const rows = [
      question("q1", 1, { question_type: "multiple_choice" }),
      question("q2", 2),
      question("q3", 3),
    ];
    const routingOptions: FormOptionRow[] = [
      { id: "yes", period_question_id: "q1", label: "Evet", position: 1, score: null, next_question_id: null, ends_form: false },
      { id: "no", period_question_id: "q1", label: "Hayır", position: 2, score: null, next_question_id: "q3", ends_form: false },
      ...scaleOptions("q2"),
      ...scaleOptions("q3"),
    ];
    const answeredNo: FormResponseRow = {
      period_question_id: "q1",
      option_id: "no",
      text_answer: null,
      cannot_evaluate: false,
    };
    expect(computeAssignmentProgress("self", rows, routingOptions, [answeredNo])).toEqual({
      answered: 1,
      total: 2,
    });
  });
});
