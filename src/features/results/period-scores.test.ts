import { describe, expect, it } from "vitest";

import { calculateCompetencyResults, RELATIONS } from "./calculate-results";
import {
  type PeriodScoreRow,
  RATER_TYPE_BY_RELATION,
  RELATION_BY_RATER_TYPE,
  toAnswerInputs,
} from "./period-scores";

function row(overrides: Partial<PeriodScoreRow>): PeriodScoreRow {
  return {
    participant_id: "p1",
    rater_type: "teammate",
    rater_key: "k1",
    competency_id: "c1",
    period_question_id: "q1",
    score: 4,
    ...overrides,
  };
}

describe("rater type mapping", () => {
  it("maps every rater type to a relation and back", () => {
    for (const [raterType, relation] of Object.entries(RELATION_BY_RATER_TYPE)) {
      expect(RATER_TYPE_BY_RELATION[relation]).toBe(raterType);
    }
    expect(Object.keys(RATER_TYPE_BY_RELATION).sort()).toEqual([...RELATIONS].sort());
  });
});

describe("toAnswerInputs", () => {
  it("turns a score row into a submitted score answer", () => {
    expect(toAnswerInputs([row({ rater_type: "self", score: 5 })])).toEqual([
      {
        participantId: "p1",
        formId: "k1",
        formStatus: "submitted",
        relation: "self",
        competencyId: "c1",
        questionId: "q1",
        answer: { kind: "score", value: 5 },
      },
    ]);
  });

  it("accepts a numeric score that comes back as text", () => {
    const [answer] = toAnswerInputs([row({ score: "3" as unknown as number })]);

    expect(answer.answer).toEqual({ kind: "score", value: 3 });
  });

  it("feeds the calculation: question average first, then competency average (AC3)", () => {
    // q1: 4 ve 2 → 3; q2: 5 → 5; yetkinlik: (3 + 5) / 2 = 4. Düz ortalama 11/3 olurdu.
    const answers = toAnswerInputs([
      row({ rater_key: "k1", period_question_id: "q1", score: 4 }),
      row({ rater_key: "k2", period_question_id: "q1", score: 2 }),
      row({ rater_key: "k1", period_question_id: "q2", score: 5 }),
    ]);

    const peer = calculateCompetencyResults(answers).find((r) => r.relation === "peer");

    expect(peer).toMatchObject({ score: 4, status: "scored", formCount: 2 });
  });
});
