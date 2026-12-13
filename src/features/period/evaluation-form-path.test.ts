import { describe, expect, it } from "vitest";

import { buildAnswersSchema } from "./evaluation-answer-schemas";
import { evaluationFormPath, shownAnswers } from "./evaluation-form-path";
import type { EvaluationOption, EvaluationQuestion, FormAnswers } from "./evaluation-form-types";

function option(id: string, position: number, route: Partial<EvaluationOption> = {}): EvaluationOption {
  return { id, label: id, position, score: null, next_question_id: null, ends_form: false, ...route };
}

function question(
  id: string,
  position: number,
  type: EvaluationQuestion["question_type"],
  options: EvaluationOption[] = [],
): EvaluationQuestion {
  return { id, body: id, position, question_type: type, options };
}

// q1 "Evet" → q4 (skips q2, q3); "Hayır" → default order; "Bitir" ends the form.
const questions: EvaluationQuestion[] = [
  question("q1", 1, "multiple_choice", [
    option("yes", 1, { next_question_id: "q4" }),
    option("no", 2),
    option("end", 3, { ends_form: true }),
  ]),
  question("q2", 2, "scale", [1, 2, 3, 4, 5].map((score) => ({ ...option(`q2-${score}`, score), score }))),
  question("q3", 3, "open_ended"),
  question("q4", 4, "true_false", [option("t", 1), option("f", 2)]),
];

const ids = (list: EvaluationQuestion[]) => list.map((item) => item.id);

describe("evaluationFormPath", () => {
  it("shows every question in order before the routing question is answered", () => {
    const path = evaluationFormPath(questions, {});
    expect(ids(path.shown)).toEqual(["q1", "q2", "q3", "q4"]);
    expect([...path.skippedIds]).toEqual([]);
  });

  it("goes to the target question of the chosen option and hides the ones in between (AC2)", () => {
    const path = evaluationFormPath(questions, { q1: { kind: "option", optionId: "yes" } });
    expect(ids(path.shown)).toEqual(["q1", "q4"]);
    expect([...path.skippedIds]).toEqual(["q2", "q3"]);
  });

  it("keeps the default order for an option without a rule and for 'Değerlendiremiyorum'", () => {
    expect(ids(evaluationFormPath(questions, { q1: { kind: "option", optionId: "no" } }).shown)).toEqual([
      "q1",
      "q2",
      "q3",
      "q4",
    ]);
    expect(ids(evaluationFormPath(questions, { q1: { kind: "cannotEvaluate" } }).shown)).toEqual([
      "q1",
      "q2",
      "q3",
      "q4",
    ]);
  });

  it("ends the form after an option that ends it", () => {
    const path = evaluationFormPath(questions, { q1: { kind: "option", optionId: "end" } });
    expect(ids(path.shown)).toEqual(["q1"]);
    expect([...path.skippedIds]).toEqual(["q2", "q3", "q4"]);
  });

  it("falls back to the default order when the target is not in this rater's form", () => {
    const withoutTarget = questions.filter((item) => item.id !== "q4");
    const path = evaluationFormPath(withoutTarget, { q1: { kind: "option", optionId: "yes" } });
    expect(ids(path.shown)).toEqual(["q1", "q2", "q3"]);
  });

  it("works the path out again when the answer changes (AC4)", () => {
    const answers: FormAnswers = { q1: { kind: "option", optionId: "yes" }, q2: { kind: "score", value: 4 } };
    expect(evaluationFormPath(questions, answers).skippedIds.has("q2")).toBe(true);
    const changed = { ...answers, q1: { kind: "option", optionId: "no" } } satisfies FormAnswers;
    expect(evaluationFormPath(questions, changed).skippedIds.has("q2")).toBe(false);
  });
});

describe("shownAnswers", () => {
  it("leaves out answers of questions the path skips (AC4)", () => {
    const answers: FormAnswers = {
      q1: { kind: "option", optionId: "yes" },
      q2: { kind: "score", value: 4 },
      q3: { kind: "text", text: "eski cevap" },
      q4: { kind: "option", optionId: "t" },
    };
    expect(shownAnswers(questions, answers)).toEqual({
      q1: { kind: "option", optionId: "yes" },
      q4: { kind: "option", optionId: "t" },
    });
  });

  it("does not require a skipped scored question (AC3)", () => {
    const answers: FormAnswers = { q1: { kind: "option", optionId: "yes" }, q4: { kind: "option", optionId: "f" } };
    const { shown } = evaluationFormPath(questions, answers);
    expect(buildAnswersSchema(shown).safeParse(shownAnswers(questions, answers)).success).toBe(true);
    // Without routing, q2 would be required.
    expect(buildAnswersSchema(questions).safeParse(answers).success).toBe(false);
  });
});
