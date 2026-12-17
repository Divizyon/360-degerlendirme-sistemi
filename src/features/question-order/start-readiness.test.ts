import { describe, expect, it } from "vitest";

import { checkReadyToStart, findStartProblems, START_PROBLEM_MESSAGES, type ReadinessQuestion } from "./start-readiness";

function makeQuestions(): ReadinessQuestion[] {
  return [
    {
      id: "q1",
      position: 1,
      questionType: "multiple_choice",
      relations: ["self"],
      options: [
        { id: "o1", nextQuestionId: "q3", endsForm: false, score: 5 },
        { id: "o2", nextQuestionId: null, endsForm: false, score: 1 },
      ],
    },
    {
      id: "q2",
      position: 2,
      questionType: "scale",
      relations: ["self"],
      options: [1, 2, 3, 4, 5].map((score) => ({ id: `s${score}`, nextQuestionId: null, endsForm: false, score })),
    },
    { id: "q3", position: 3, questionType: "open_ended", relations: ["self"], options: [] },
  ];
}

describe("findStartProblems (AC4)", () => {
  it("is empty for a ready period", () => {
    expect(findStartProblems(makeQuestions())).toEqual([]);
    expect(checkReadyToStart(makeQuestions())).toEqual({ ok: true });
  });

  it("blocks a period without questions", () => {
    expect(checkReadyToStart([])).toEqual({
      ok: false,
      problems: [{ kind: "no_questions", message: START_PROBLEM_MESSAGES.no_questions, questionIds: [] }],
    });
  });

  it("blocks a missing score", () => {
    const questions = makeQuestions();
    questions[0] = { ...questions[0], options: [{ id: "o1", nextQuestionId: null, endsForm: false, score: null }] };
    expect(findStartProblems(questions)).toEqual([
      { kind: "missing_scores", message: START_PROBLEM_MESSAGES.missing_scores, questionIds: ["q1"] },
    ]);
  });

  it("checks only for missing questions in an inventory, whose options may have no score", () => {
    const questions = makeQuestions();
    questions[0] = { ...questions[0], options: [{ id: "o1", nextQuestionId: null, endsForm: false, score: null }] };
    expect(findStartProblems(questions, { isInventory: true })).toEqual([]);
    expect(findStartProblems([], { isInventory: true }).map((problem) => problem.kind)).toEqual(["no_questions"]);
  });

  it("blocks a type the form cannot show", () => {
    const questions = makeQuestions();
    questions[2] = { ...questions[2], questionType: "true_false" };
    expect(findStartProblems(questions).map((problem) => problem.kind)).toEqual(["missing_type"]);
  });

  it("blocks an invalid routing rule (T1.2.2 AC5)", () => {
    const questions = makeQuestions();
    questions[2] = { ...questions[2], position: 0 };
    expect(findStartProblems(questions)).toEqual([
      { kind: "invalid_routes", message: START_PROBLEM_MESSAGES.invalid_routes, questionIds: ["q1"] },
    ]);
  });
});
