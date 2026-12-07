import { describe, expect, it } from "vitest";

import { toRoutingQuestions } from "./routing-rows";
import { invalidOptionsOf, routeTargets } from "./route-targets";

const questions = [
  {
    id: "q1",
    position: 1,
    body: "Seçenekli",
    questionType: "multiple_choice" as const,
    relations: ["self" as const],
    options: [{ id: "o1", nextQuestionId: null }],
  },
  { id: "q3", position: 3, body: "Üçüncü", questionType: "scale" as const, relations: ["self" as const], options: [] },
  { id: "q2", position: 2, body: "İkinci", questionType: "scale" as const, relations: ["mentor" as const], options: [] },
];

describe("routeTargets (AC2)", () => {
  it("offers only later questions with a shared relation, in order", () => {
    expect(routeTargets(questions, questions[0])).toEqual([{ id: "q3", label: "3. Üçüncü" }]);
  });
});

describe("invalidOptionsOf (AC5)", () => {
  it("maps one question's invalid rules by option", () => {
    const map = invalidOptionsOf(
      [
        { questionId: "q1", optionId: "o1", targetQuestionId: "q2", problem: "no_shared_relation" },
        { questionId: "q9", optionId: "o9", targetQuestionId: "q2", problem: "target_missing" },
      ],
      "q1",
    );
    expect([...map]).toEqual([["o1", "no_shared_relation"]]);
  });
});

describe("toRoutingQuestions", () => {
  it("reads rows and drops unknown relations", () => {
    expect(
      toRoutingQuestions([
        {
          id: "q1",
          position: 1,
          question_type: "multiple_choice",
          rater_types: ["self", "some_future_value"],
          question_options: [{ id: "o1", next_question_id: "q2" }],
        },
      ]),
    ).toEqual([
      {
        id: "q1",
        position: 1,
        questionType: "multiple_choice",
        relations: ["self"],
        options: [{ id: "o1", nextQuestionId: "q2" }],
      },
    ]);
  });

  it("throws on rows in an unexpected shape", () => {
    expect(() => toRoutingQuestions([{ id: 1 }])).toThrow();
  });
});
