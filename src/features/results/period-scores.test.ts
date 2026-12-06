import { describe, expect, it } from "vitest";

import { calculateCompetencyResults, RELATIONS } from "./calculate-results";
import { isParticipantRelation, type PeriodScoreRow, type RaterType, toAnswerInputs } from "./period-scores";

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

describe("isParticipantRelation", () => {
  it("uses the database names for the four relations that evaluate a participant", () => {
    expect(RELATIONS).toEqual(["self", "teammate", "mentor", "program_team"]);
    for (const relation of RELATIONS) expect(isParticipantRelation(relation)).toBe(true);
  });

  it.each(["member_to_mentor", "member_to_program_team", "peer", "directorate"])(
    "rejects %s: it does not evaluate a participant",
    (raterType) => {
      expect(isParticipantRelation(raterType)).toBe(false);
    },
  );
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

    const teammate = calculateCompetencyResults(answers).find((r) => r.relation === "teammate");

    expect(teammate).toMatchObject({ score: 4, status: "scored", formCount: 2 });
  });

  it("skips rows of evaluations that do not evaluate a participant (member_to_*)", () => {
    // Veritabanının yeni değerleri; tipler yeniden üretilene kadar elle verilir.
    const answers = toAnswerInputs([
      row({ rater_type: "member_to_mentor" as RaterType }),
      row({ rater_type: "member_to_program_team" as RaterType }),
      row({ rater_type: "mentor" }),
    ]);

    expect(answers.map((a) => a.relation)).toEqual(["mentor"]);
  });

  it("adds the question weight from period_questions", () => {
    const weights = new Map([["q1", 2]]);
    const [withWeight, withoutWeight] = toAnswerInputs(
      [row({ period_question_id: "q1" }), row({ period_question_id: "q2" })],
      weights,
    );

    expect(withWeight.questionWeight).toBe(2);
    expect(withoutWeight.questionWeight).toBeUndefined();
  });

  it("passes the rater id through for mentor rows only when the database gives it", () => {
    const [mentor, teammate] = toAnswerInputs([
      row({ rater_type: "mentor", rater_id: "m1" }),
      row({ rater_type: "teammate", rater_id: null }),
    ]);

    expect(mentor.raterId).toBe("m1");
    expect(teammate.raterId).toBeUndefined();
  });
});
