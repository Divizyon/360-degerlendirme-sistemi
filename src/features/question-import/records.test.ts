import { describe, expect, it } from "vitest";

import type { ValidRow } from "@/lib/import/validate-rows";

import { buildQuestionRecords } from "./records";
import type { QuestionRow } from "./schemas";

function row(rowNumber: number, data: Partial<QuestionRow>): ValidRow<QuestionRow> {
  return {
    rowNumber,
    data: {
      body: "Geri bildirim verir",
      questionType: "scale",
      competencyId: "c1",
      relations: ["self"],
      options: [],
      ...data,
    },
  };
}

function ids() {
  let count = 0;
  return () => `q${++count}`;
}

describe("buildQuestionRecords", () => {
  it("adds questions after the existing ones and links options to their question", () => {
    const result = buildQuestionRecords({
      periodId: "p1",
      existingPositions: [1, 4, 2],
      newId: ids(),
      rows: [
        row(2, { body: "Geri bildirim verir" }),
        row(5, {
          body: "Sunum yapar",
          questionType: "multiple_choice",
          competencyId: "c2",
          options: [
            { label: "Her zaman", score: 5 },
            { label: "Bazen", score: 3 },
          ],
        }),
        row(6, { body: "Neyi geliştirmeli?", questionType: "open_ended" }),
      ],
    });

    expect(result.questions).toEqual([
      { id: "q1", period_id: "p1", body: "Geri bildirim verir", question_type: "scale", competency_id: "c1", position: 5 },
      { id: "q2", period_id: "p1", body: "Sunum yapar", question_type: "multiple_choice", competency_id: "c2", position: 6 },
      { id: "q3", period_id: "p1", body: "Neyi geliştirmeli?", question_type: "open_ended", competency_id: "c1", position: 7 },
    ]);
    expect(result.options).toEqual([
      { period_question_id: "q2", label: "Her zaman", score: 5, position: 1 },
      { period_question_id: "q2", label: "Bazen", score: 3, position: 2 },
    ]);
  });

  it("starts at position 1 in an empty period", () => {
    const result = buildQuestionRecords({ periodId: "p1", existingPositions: [], newId: ids(), rows: [row(2, {})] });
    expect(result.questions[0].position).toBe(1);
  });

  it("makes real unique ids by default", () => {
    const result = buildQuestionRecords({ periodId: "p1", existingPositions: [], rows: [row(2, {}), row(3, {})] });
    const [first, second] = result.questions.map((question) => question.id);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(first).not.toBe(second);
  });
});
