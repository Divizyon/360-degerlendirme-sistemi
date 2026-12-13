import { describe, expect, it } from "vitest";
import {
  type AnswerInput,
  calculateCompetencyResults,
  formatScore,
  groupComments,
} from "./calculate-results";

function score(
  value: number,
  overrides: Partial<AnswerInput> = {}
): AnswerInput {
  return {
    participantId: "p1",
    formId: "f1",
    formStatus: "submitted",
    relation: "teammate",
    competencyId: "communication",
    questionId: "q1",
    answer: { kind: "score", value },
    ...overrides,
  };
}

const cannotEvaluate = { kind: "cannotEvaluate" } as const;
const text = (t: string) => ({ kind: "text", text: t }) as const;

function findResult(
  results: ReturnType<typeof calculateCompetencyResults>,
  competencyId: string,
  relation: AnswerInput["relation"],
  participantId = "p1"
) {
  return results.find(
    (r) =>
      r.participantId === participantId &&
      r.competencyId === competencyId &&
      r.relation === relation
  );
}

describe("calculateCompetencyResults", () => {
  it("averages each question first, then the competency (AC3)", () => {
    // q1: (5 + 3) / 2 = 4 · q2: 2 → yetkinlik: (4 + 2) / 2 = 3
    // Düz ortalama (5 + 3 + 2) / 3 = 3,33 olurdu; bu yanlış.
    const results = calculateCompetencyResults([
      score(5, { formId: "f1", questionId: "q1" }),
      score(3, { formId: "f2", questionId: "q1" }),
      score(2, { formId: "f1", questionId: "q2" }),
    ]);

    expect(findResult(results, "communication", "teammate")).toEqual({
      participantId: "p1",
      competencyId: "communication",
      relation: "teammate",
      score: 3,
      status: "scored",
      formCount: 2,
    });
  });

  it("uses only submitted forms (AC1)", () => {
    const results = calculateCompetencyResults([
      score(4, { formId: "f1" }),
      score(1, { formId: "f2", formStatus: "draft" }),
      score(1, { formId: "f3", formStatus: "notCompleted" }),
    ]);

    const result = findResult(results, "communication", "teammate");
    expect(result?.score).toBe(4);
    expect(result?.formCount).toBe(1);
  });

  it("ignores 'cannot evaluate' and does not count it as zero (AC2)", () => {
    const results = calculateCompetencyResults([
      score(4, { formId: "f1" }),
      score(0, { formId: "f2", answer: cannotEvaluate }),
    ]);

    expect(findResult(results, "communication", "teammate")?.score).toBe(4);
  });

  it("ignores open-ended answers in the average (AC2)", () => {
    const results = calculateCompetencyResults([
      score(2),
      score(0, { questionId: "q2", answer: text("Güzel sunum yaptı.") }),
    ]);

    expect(findResult(results, "communication", "teammate")?.score).toBe(2);
  });

  it("returns no score, not zero, when every answer is 'cannot evaluate'", () => {
    const results = calculateCompetencyResults([
      score(0, { answer: cannotEvaluate }),
      score(0, { answer: cannotEvaluate, questionId: "q2" }),
    ]);

    expect(findResult(results, "communication", "teammate")).toEqual({
      participantId: "p1",
      competencyId: "communication",
      relation: "teammate",
      score: null,
      status: "noScore",
      formCount: 0,
    });
  });

  it("calculates each relation separately (AC4)", () => {
    const results = calculateCompetencyResults([
      score(5, { relation: "self", formId: "f1" }),
      score(3, { relation: "teammate", formId: "f2" }),
      score(4, { relation: "mentor", formId: "f3" }),
      score(2, { relation: "program_team", formId: "f4" }),
    ]);

    expect(findResult(results, "communication", "self")?.score).toBe(5);
    expect(findResult(results, "communication", "teammate")?.score).toBe(3);
    expect(findResult(results, "communication", "mentor")?.score).toBe(4);
    expect(findResult(results, "communication", "program_team")?.score).toBe(2);
  });

  it("marks a relation without submitted forms as 'no evaluation' (AC5)", () => {
    const results = calculateCompetencyResults([
      score(4, { relation: "self", formId: "f1" }),
      score(3, { relation: "mentor", formId: "f2", formStatus: "draft" }),
    ]);

    expect(findResult(results, "communication", "mentor")).toEqual({
      participantId: "p1",
      competencyId: "communication",
      relation: "mentor",
      score: null,
      status: "noEvaluation",
      formCount: 0,
    });
    expect(findResult(results, "communication", "teammate")?.status).toBe(
      "noEvaluation"
    );
    expect(findResult(results, "communication", "program_team")?.status).toBe(
      "noEvaluation"
    );
  });

  it("returns one result per competency and relation, with no overall period score (AC7)", () => {
    const results = calculateCompetencyResults([
      score(4, { competencyId: "communication" }),
      score(2, { competencyId: "teamwork" }),
    ]);

    // 2 yetkinlik × 4 ilişki
    expect(results).toHaveLength(8);
    expect(findResult(results, "communication", "teammate")?.score).toBe(4);
    expect(findResult(results, "teamwork", "teammate")?.score).toBe(2);
  });

  it("keeps the unrounded score", () => {
    // q1: 4 · q2: (4 + 3) / 2 = 3,5 · q3: 3 · q4: 4 → (4 + 3,5 + 3 + 4) / 4 = 3,625
    const results = calculateCompetencyResults([
      score(4, { formId: "f1", questionId: "q1" }),
      score(4, { formId: "f1", questionId: "q2" }),
      score(3, { formId: "f2", questionId: "q2" }),
      score(3, { formId: "f1", questionId: "q3" }),
      score(4, { formId: "f1", questionId: "q4" }),
    ]);

    expect(findResult(results, "communication", "teammate")?.score).toBe(3.625);
  });

  it("returns an empty list when there are no answers", () => {
    expect(calculateCompetencyResults([])).toEqual([]);
  });

  it.each([0, 6, 2.5, Number.NaN])(
    "throws for a score outside 1–5: %s",
    (value) => {
      expect(() => calculateCompetencyResults([score(value)])).toThrow();
    }
  );

  describe("participants", () => {
    it("never mixes the answers of different participants", () => {
      const results = calculateCompetencyResults([
        score(5, { participantId: "ayse", formId: "f1" }),
        score(5, { participantId: "ayse", formId: "f2" }),
        score(1, { participantId: "mehmet", formId: "f3" }),
      ]);

      expect(findResult(results, "communication", "teammate", "ayse")?.score).toBe(5);
      expect(findResult(results, "communication", "teammate", "mehmet")?.score).toBe(1);
      // 2 katılımcı × 1 yetkinlik × 4 ilişki
      expect(results).toHaveLength(8);
    });

    it("lists only the competencies that belong to each participant", () => {
      const results = calculateCompetencyResults([
        score(4, { participantId: "ayse", competencyId: "communication" }),
        score(3, { participantId: "mehmet", competencyId: "teamwork" }),
      ]);

      expect(findResult(results, "teamwork", "teammate", "ayse")).toBeUndefined();
      expect(
        findResult(results, "communication", "teammate", "mehmet")
      ).toBeUndefined();
    });
  });

  describe("formCount", () => {
    it("counts distinct forms, not answers", () => {
      // f1 iki soruya, f2 bir soruya cevap verdi → 2 form
      const results = calculateCompetencyResults([
        score(4, { formId: "f1", questionId: "q1" }),
        score(3, { formId: "f1", questionId: "q2" }),
        score(5, { formId: "f2", questionId: "q1" }),
      ]);

      expect(findResult(results, "communication", "teammate")?.formCount).toBe(2);
    });

    it("does not count a form whose answers in this competency are all 'cannot evaluate'", () => {
      const results = calculateCompetencyResults([
        score(4, { formId: "f1" }),
        score(0, { formId: "f2", answer: cannotEvaluate }),
        score(0, { formId: "f3", answer: text("Yorum") }),
      ]);

      expect(findResult(results, "communication", "teammate")?.formCount).toBe(1);
    });

    it("counts forms separately for each relation", () => {
      const results = calculateCompetencyResults([
        score(4, { relation: "teammate", formId: "f1" }),
        score(4, { relation: "teammate", formId: "f2" }),
        score(4, { relation: "teammate", formId: "f3" }),
        score(5, { relation: "self", formId: "f4" }),
      ]);

      expect(findResult(results, "communication", "teammate")?.formCount).toBe(3);
      expect(findResult(results, "communication", "self")?.formCount).toBe(1);
    });
  });

  it("weights each question's average by its question weight (PO, 6 Aralık)", () => {
    // q1: 5 (ağırlık 3) · q2: (2 + 4) / 2 = 3 (ağırlık 1) → (5×3 + 3×1) / 4 = 4,5
    const results = calculateCompetencyResults([
      score(5, { formId: "f1", questionId: "q1", questionWeight: 3 }),
      score(2, { formId: "f1", questionId: "q2", questionWeight: 1 }),
      score(4, { formId: "f2", questionId: "q2", questionWeight: 1 }),
    ]);

    expect(findResult(results, "communication", "teammate")?.score).toBe(4.5);
  });

  it("treats a missing question weight as 1", () => {
    const results = calculateCompetencyResults([
      score(5, { questionId: "q1", questionWeight: 1 }),
      score(3, { questionId: "q2" }),
    ]);

    expect(findResult(results, "communication", "teammate")?.score).toBe(4);
  });

  it.each([0, -1, Number.NaN])("throws for a question weight that is not positive: %s", (questionWeight) => {
    expect(() => calculateCompetencyResults([score(4, { questionWeight })])).toThrow(RangeError);
  });

  it("throws when the same question comes with different weights", () => {
    expect(() =>
      calculateCompetencyResults([
        score(4, { formId: "f1", questionWeight: 1 }),
        score(4, { formId: "f2", questionWeight: 2 }),
      ]),
    ).toThrow(RangeError);
  });
  it("adds a separate result for each mentor besides the combined one (PO, 6 Aralık)", () => {
    // m1: 5 · m2: 3 → birleşik mentor puanı (5 + 3) / 2 = 4
    const results = calculateCompetencyResults([
      score(5, { relation: "mentor", formId: "f1", raterId: "m1" }),
      score(3, { relation: "mentor", formId: "f2", raterId: "m2" }),
    ]);
    const mentor = results.filter((r) => r.relation === "mentor");

    expect(mentor.map((r) => [r.raterId, r.score, r.formCount])).toEqual([
      [undefined, 4, 2],
      ["m1", 5, 1],
      ["m2", 3, 1],
    ]);
  });

  it("does not split a teammate result by rater, even if an id comes in", () => {
    const results = calculateCompetencyResults([
      score(5, { formId: "f1", raterId: "t1" }),
      score(3, { formId: "f2", raterId: "t2" }),
    ]);

    expect(results.filter((r) => r.relation === "teammate")).toHaveLength(1);
    expect(findResult(results, "communication", "teammate")?.raterId).toBeUndefined();
  });
});

describe("formatScore", () => {
  it.each([
    [3.625, "3,6"],
    [3.65, "3,7"],
    [3.66, "3,7"],
    [4, "4,0"],
    [1, "1,0"],
    [5, "5,0"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatScore(value)).toBe(expected);
  });
});

describe("groupComments", () => {
  it("groups open-ended answers and comments by competency and relation (AC6)", () => {
    const groups = groupComments([
      score(0, { answer: text("Açık iletişim kuruyor.") }),
      score(4, { comment: "Toplantılarda net." }),
      score(0, { relation: "mentor", answer: text("Geri bildirime açık.") }),
      score(0, { competencyId: "teamwork", answer: text("Yardımsever.") }),
    ]);

    expect(groups).toEqual([
      {
        participantId: "p1",
        competencyId: "communication",
        relation: "teammate",
        texts: ["Açık iletişim kuruyor.", "Toplantılarda net."],
      },
      {
        participantId: "p1",
        competencyId: "communication",
        relation: "mentor",
        texts: ["Geri bildirime açık."],
      },
      {
        participantId: "p1",
        competencyId: "teamwork",
        relation: "teammate",
        texts: ["Yardımsever."],
      },
    ]);
  });

  it("never mixes the comments of different participants", () => {
    const groups = groupComments([
      score(0, { participantId: "ayse", answer: text("Ayşe için yorum.") }),
      score(0, { participantId: "mehmet", answer: text("Mehmet için yorum.") }),
    ]);

    expect(groups.map((g) => [g.participantId, g.texts])).toEqual([
      ["ayse", ["Ayşe için yorum."]],
      ["mehmet", ["Mehmet için yorum."]],
    ]);
  });

  it("skips forms that are not submitted and blank texts", () => {
    const groups = groupComments([
      score(0, { formStatus: "draft", answer: text("Taslak yorum.") }),
      score(0, { answer: text("   ") }),
      score(3, { comment: "" }),
    ]);

    expect(groups).toEqual([]);
  });

  it("keeps each mentor's comments apart and leaves teammates together", () => {
    const groups = groupComments([
      score(0, { relation: "mentor", raterId: "m1", answer: text("Birinci mentor") }),
      score(0, { relation: "mentor", raterId: "m2", answer: text("İkinci mentor") }),
      score(0, { raterId: "t1", answer: text("Akran 1") }),
      score(0, { raterId: "t2", answer: text("Akran 2") }),
    ]);

    expect(groups.map((g) => [g.relation, g.raterId, g.texts])).toEqual([
      ["mentor", "m1", ["Birinci mentor"]],
      ["mentor", "m2", ["İkinci mentor"]],
      ["teammate", undefined, ["Akran 1", "Akran 2"]],
    ]);
  });
});
