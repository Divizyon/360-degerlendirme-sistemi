import { describe, expect, it } from "vitest";

import {
  answersToClear,
  buildFormPath,
  checkEndRoute,
  checkRoute,
  findInvalidRoutes,
  nextQuestionId,
  sharedRelations,
  type RoutingQuestion,
} from "./routing-rules";

// q1 (multiple choice: o1 → q3, o2 no rule, o3 ends the form) · q2 · q3 · q4. All for self and mentor.
function makeQuestions(overrides: Partial<Record<string, Partial<RoutingQuestion>>> = {}) {
  const base: RoutingQuestion[] = [
    {
      id: "q1",
      position: 1,
      questionType: "multiple_choice",
      relations: ["self", "mentor"],
      options: [
        { id: "o1", nextQuestionId: "q3", endsForm: false },
        { id: "o2", nextQuestionId: null, endsForm: false },
        { id: "o3", nextQuestionId: null, endsForm: true },
      ],
    },
    { id: "q2", position: 2, questionType: "scale", relations: ["self", "mentor"], options: [] },
    { id: "q3", position: 3, questionType: "open_ended", relations: ["self", "mentor"], options: [] },
    { id: "q4", position: 4, questionType: "scale", relations: ["self", "mentor"], options: [] },
  ];
  return base.map((question) => ({ ...question, ...overrides[question.id] }));
}

const source = (questions: RoutingQuestion[], id = "q1") => questions.find((q) => q.id === id)!;

describe("checkRoute (AC2)", () => {
  it("accepts a later question with a shared relation", () => {
    const questions = makeQuestions();
    expect(checkRoute(questions, source(questions), "q4")).toBeNull();
  });

  it("refuses a question that is not later, so loops cannot happen", () => {
    const questions = makeQuestions({ q1: { position: 3 }, q3: { position: 1 } });
    expect(checkRoute(questions, source(questions), "q3")).toBe("target_not_after");
  });

  it("refuses the question itself", () => {
    const questions = makeQuestions();
    expect(checkRoute(questions, source(questions), "q1")).toBe("target_is_source");
  });

  it("refuses a question that is not in the period", () => {
    const questions = makeQuestions();
    expect(checkRoute(questions, source(questions), "other")).toBe("target_missing");
  });

  it("refuses a target without a shared relation", () => {
    const questions = makeQuestions({ q4: { relations: ["teammate"] } });
    expect(checkRoute(questions, source(questions), "q4")).toBe("no_shared_relation");
  });

  it("allows rules only on multiple choice questions", () => {
    const questions = makeQuestions();
    expect(checkRoute(questions, source(questions, "q2"), "q4")).toBe("source_not_multiple_choice");
  });
});

describe("checkEndRoute (AC1)", () => {
  it("allows 'Formu bitir' only on multiple choice questions", () => {
    const questions = makeQuestions();
    expect(checkEndRoute(source(questions))).toBeNull();
    expect(checkEndRoute(source(questions, "q2"))).toBe("source_not_multiple_choice");
  });
});

describe("findInvalidRoutes (AC5)", () => {
  it("is empty when every rule is valid", () => {
    expect(findInvalidRoutes(makeQuestions())).toEqual([]);
  });

  it("reports a rule that became invalid after reordering, without removing it", () => {
    const questions = makeQuestions({ q1: { position: 5 } });
    expect(findInvalidRoutes(questions)).toEqual([
      { questionId: "q1", optionId: "o1", targetQuestionId: "q3", problem: "target_not_after" },
    ]);
    expect(source(questions).options[0].nextQuestionId).toBe("q3");
  });

  it("reports 'Formu bitir' on a question that is no longer multiple choice", () => {
    const questions = makeQuestions({ q1: { questionType: "scale" } });
    expect(findInvalidRoutes(questions)).toContainEqual({
      questionId: "q1",
      optionId: "o3",
      targetQuestionId: null,
      problem: "source_not_multiple_choice",
    });
  });

  it("reports a rule whose target lost the shared relation", () => {
    const questions = makeQuestions({ q3: { relations: ["teammate"] } });
    expect(findInvalidRoutes(questions)).toMatchObject([{ optionId: "o1", problem: "no_shared_relation" }]);
  });
});

describe("sharedRelations", () => {
  it("lists the relations both questions have", () => {
    const questions = makeQuestions({ q3: { relations: ["mentor", "teammate"] } });
    expect(sharedRelations(source(questions), source(questions, "q3"))).toEqual(["mentor"]);
  });
});

describe("nextQuestionId (AC3)", () => {
  it("follows the rule of the chosen option", () => {
    expect(nextQuestionId(makeQuestions(), "self", "q1", "o1")).toBe("q3");
  });

  it("uses the default order without a rule, for 'Değerlendiremiyorum' and without an answer", () => {
    const questions = makeQuestions();
    expect(nextQuestionId(questions, "self", "q1", "o2")).toBe("q2");
    expect(nextQuestionId(questions, "self", "q1", null)).toBe("q2");
    expect(nextQuestionId(questions, "self", "q2", null)).toBe("q3");
  });

  it("applies a rule only in a relation the target has", () => {
    const questions = makeQuestions({ q3: { relations: ["self"] } });
    expect(nextQuestionId(questions, "self", "q1", "o1")).toBe("q3");
    expect(nextQuestionId(questions, "mentor", "q1", "o1")).toBe("q2");
  });

  it("never applies an invalid rule", () => {
    const questions = makeQuestions({ q1: { position: 3.5 } });
    // Form order is q2, q3, q1, q4; the rule q1 → q3 points back.
    expect(nextQuestionId(questions, "self", "q1", "o1")).toBe("q4");
  });

  it("ends the form after an option with 'Formu bitir' (AC1)", () => {
    expect(nextQuestionId(makeQuestions(), "self", "q1", "o3")).toBeNull();
  });

  it("returns null at the end of the form", () => {
    expect(nextQuestionId(makeQuestions(), "self", "q4", null)).toBeNull();
  });
});

describe("buildFormPath (AC3, AC4)", () => {
  it("skips the questions a rule jumps over", () => {
    const path = buildFormPath(makeQuestions(), "self", new Map([["q1", "o1"]]));
    expect(path).toEqual({ shown: ["q1", "q3", "q4"], skipped: ["q2"] });
  });

  it("shows every question in the default order without rules", () => {
    const path = buildFormPath(makeQuestions(), "mentor", new Map([["q1", "o2"]]));
    expect(path).toEqual({ shown: ["q1", "q2", "q3", "q4"], skipped: [] });
  });

  it("skips every later question after 'Formu bitir' (AC1, AC4)", () => {
    const path = buildFormPath(makeQuestions(), "self", new Map([["q1", "o3"]]));
    expect(path).toEqual({ shown: ["q1"], skipped: ["q2", "q3", "q4"] });
  });

  it("only walks the questions of the relation", () => {
    const questions = makeQuestions({ q2: { relations: ["teammate"] } });
    expect(buildFormPath(questions, "self", new Map()).shown).toEqual(["q1", "q3", "q4"]);
  });
});

describe("answersToClear (AC4)", () => {
  it("clears answers of questions the new answer skips", () => {
    const answers = new Map<string, string | null>([
      ["q1", "o1"],
      ["q2", null],
      ["q3", null],
    ]);
    expect(answersToClear(makeQuestions(), "self", answers)).toEqual(["q2"]);
  });

  it("clears every later answer when the new answer ends the form", () => {
    const answers = new Map<string, string | null>([
      ["q1", "o3"],
      ["q2", null],
      ["q4", null],
    ]);
    expect(answersToClear(makeQuestions(), "self", answers)).toEqual(["q2", "q4"]);
  });

  it("clears nothing when the path keeps every answered question", () => {
    const answers = new Map<string, string | null>([
      ["q1", "o2"],
      ["q2", null],
    ]);
    expect(answersToClear(makeQuestions(), "self", answers)).toEqual([]);
  });
});
