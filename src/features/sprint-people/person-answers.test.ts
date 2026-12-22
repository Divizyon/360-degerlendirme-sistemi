import { describe, expect, it } from "vitest";

import {
  answerText,
  CANNOT_EVALUATE_TEXT,
  groupReceivedAnswers,
  rateeResponseRowsSchema,
  type RateeResponseRow,
} from "./person-answers";

function row(over: Partial<RateeResponseRow>): RateeResponseRow {
  return {
    round: 1,
    rater_type: "self",
    form_no: 1,
    period_question_id: "q1",
    question_position: 1,
    competency_id: null,
    option_id: null,
    option_ids: null,
    score: null,
    text_answer: null,
    cannot_evaluate: false,
    ...over,
  };
}

const options = new Map([
  ["o4", { id: "o4", label: "Katılıyorum", score: 4 }],
  ["o5", { id: "o5", label: "5", score: 5 }],
  ["m1", { id: "m1", label: "Planlama", score: null }],
  ["m2", { id: "m2", label: "Sunum", score: null }],
]);

describe("answerText", () => {
  it("writes text, option (+score), multiple options, score and cannot-evaluate", () => {
    expect(answerText(row({ text_answer: "  İyi iş  " }), options)).toBe("İyi iş");
    expect(answerText(row({ option_id: "o4", score: 4 }), options)).toBe("Katılıyorum (4)");
    expect(answerText(row({ option_id: "o5", score: 5 }), options)).toBe("5");
    expect(answerText(row({ option_ids: ["m1", "m2"] }), options)).toBe("Planlama, Sunum");
    expect(answerText(row({ score: 3.5 }), options)).toBe("3,5");
    expect(answerText(row({ cannot_evaluate: true }), options)).toBe(CANNOT_EVALUATE_TEXT);
    expect(answerText(row({}), options)).toBe("—");
  });
});

describe("groupReceivedAnswers", () => {
  const questions = [
    { id: "q1", body: "Soru bir", position: 1 },
    { id: "q2", body: "Soru iki", position: 2 },
  ];

  it("groups by relation (self, peer, mentor order) and form number; questions in order", () => {
    const period = groupReceivedAnswers({
      periodId: "p",
      title: "Sprint 1",
      round: 2,
      rows: [
        row({ rater_type: "mentor", period_question_id: "q2", question_position: 2, score: 4 }),
        row({ rater_type: "teammate", form_no: 2, score: 3 }),
        row({ rater_type: "teammate", form_no: 1, period_question_id: "q2", question_position: 2, text_answer: "Açık" }),
        row({ rater_type: "teammate", form_no: 1, score: 5 }),
        row({ rater_type: "self", score: 4 }),
      ],
      questions,
      options: [],
    });
    expect(period.round).toBe(2);
    expect(period.relations.map((r) => r.raterType)).toEqual(["self", "teammate", "mentor"]);
    const peer = period.relations[1];
    expect(peer.forms.map((f) => f.formNo)).toEqual([1, 2]);
    expect(peer.forms[0].answers.map((a) => [a.question, a.answer])).toEqual([
      ["Soru bir", "5"],
      ["Soru iki", "Açık"],
    ]);
  });

  it("akran eşiği yok: tek akran formunun yanıtları da gösterilir; yanıtsız satır ilişki açmaz", () => {
    const period = groupReceivedAnswers({
      periodId: "p",
      title: "S",
      round: 1,
      rows: [row({ rater_type: "teammate", form_no: 1 }), row({ rater_type: "mentor", form_no: null, period_question_id: null })],
      questions,
      options: [],
    });
    expect(period.relations.map((relation) => [relation.raterType, relation.forms.length])).toEqual([["teammate", 1]]);
  });

  it("parses the RPC rows (numeric score as text) and has no rater identity field", () => {
    const [parsed] = rateeResponseRowsSchema.parse([{ ...row({}), score: "4.50" }]);
    expect(parsed.score).toBe(4.5);
    expect(Object.keys(parsed)).not.toContain("rater_id");
  });
});
