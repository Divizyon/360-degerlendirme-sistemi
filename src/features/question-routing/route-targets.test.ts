import { describe, expect, it } from "vitest";

import { toRoutingQuestions } from "./routing-rows";
import {
  invalidOptionsOf,
  routeSummary,
  routeTargets,
  toLabelledRoutingQuestions,
} from "./route-targets";

const questions = [
  {
    id: "q1",
    position: 1,
    body: "Seçenekli",
    questionType: "multiple_choice" as const,
    relations: ["self" as const],
    options: [{ id: "o1", nextQuestionId: null, endsForm: false }],
  },
  { id: "q3", position: 3, body: "Üçüncü", questionType: "scale" as const, relations: ["self" as const], options: [] },
  { id: "q2", position: 2, body: "İkinci", questionType: "scale" as const, relations: ["mentor" as const], options: [] },
];

describe("routeTargets (AC2)", () => {
  it("offers only later questions with a shared relation, in order", () => {
    expect(routeTargets(questions, questions[0])).toEqual([{ id: "q3", label: "3. Üçüncü" }]);
  });
});

describe("toLabelledRoutingQuestions", () => {
  it("sorts by position and numbers the questions 1..n like the list", () => {
    const labelled = toLabelledRoutingQuestions(questions);
    expect(labelled.map((question) => [question.id, question.number])).toEqual([
      ["q1", 1],
      ["q2", 2],
      ["q3", 3],
    ]);
  });

  it("uses the list number in labels when positions have gaps", () => {
    const gapped = toLabelledRoutingQuestions([questions[0], { ...questions[1], position: 7 }]);
    expect(routeTargets(gapped, gapped[0])).toEqual([{ id: "q3", label: "2. Üçüncü" }]);
  });
});

describe("routeSummary (AC5)", () => {
  const labelled = toLabelledRoutingQuestions(questions);

  it("names the target question", () => {
    expect(routeSummary(labelled, { nextQuestionId: "q3", endsForm: false })).toBe("3. Üçüncü sorusuna geçer");
  });

  it("says when the option ends the form", () => {
    expect(routeSummary(labelled, { nextQuestionId: null, endsForm: true })).toBe("Formu bitirir");
  });

  it("is empty without a rule and flags a missing target", () => {
    expect(routeSummary(labelled, { nextQuestionId: null, endsForm: false })).toBeNull();
    expect(routeSummary(labelled, { nextQuestionId: "gone", endsForm: false })).toBe(
      "Geçersiz hedefe yönlendiriyor",
    );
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
          question_options: [
            { id: "o1", next_question_id: "q2", ends_form: false },
            { id: "o2", next_question_id: null, ends_form: true },
          ],
        },
      ]),
    ).toEqual([
      {
        id: "q1",
        position: 1,
        questionType: "multiple_choice",
        relations: ["self"],
        options: [
          { id: "o1", nextQuestionId: "q2", endsForm: false },
          { id: "o2", nextQuestionId: null, endsForm: true },
        ],
      },
    ]);
  });

  it("throws on rows in an unexpected shape", () => {
    expect(() => toRoutingQuestions([{ id: 1 }])).toThrow();
  });
});
