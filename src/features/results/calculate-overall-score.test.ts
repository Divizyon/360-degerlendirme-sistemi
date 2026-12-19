import { describe, expect, it } from "vitest";

import { calculateOverallScore, calculateTypeScore } from "./calculate-overall-score";
import { formatScore } from "./calculate-results";

describe("calculateTypeScore", () => {
  it("averages each question first, then the questions (AC1)", () => {
    // Question 1: (4 + 5) / 2 = 4.5, question 2: 3 → (4.5 + 3) / 2 = 3.75
    const score = calculateTypeScore([
      { questionId: "q1", scores: [4, 5] },
      { questionId: "q2", scores: [3] },
    ]);
    expect(score).toBe(3.75);
  });

  it("gives every question the same weight when no weight is set", () => {
    // A question with many answers does not count more than one with few.
    const score = calculateTypeScore([
      { questionId: "q1", scores: [5, 5, 5, 5] },
      { questionId: "q2", scores: [1] },
    ]);
    expect(score).toBe(3);
  });

  it("uses question weights as multipliers (AC2)", () => {
    // (4.5 × 2 + 3 × 1) / 3 = 4
    const score = calculateTypeScore([
      { questionId: "q1", scores: [4, 5], weight: 2 },
      { questionId: "q2", scores: [3] },
    ]);
    expect(score).toBe(4);
  });

  it("skips questions without valid scores", () => {
    const score = calculateTypeScore([
      { questionId: "q1", scores: [4] },
      { questionId: "q2", scores: [], weight: 5 },
    ]);
    expect(score).toBe(4);
  });

  it.each([[[]], [[{ questionId: "q1", scores: [] }]]])(
    "returns null when no question has a score: %j",
    (questions) => {
      expect(calculateTypeScore(questions)).toBeNull();
    }
  );

  it("does not round (AC5)", () => {
    const score = calculateTypeScore([
      { questionId: "q1", scores: [4, 3, 3] },
      { questionId: "q2", scores: [4] },
    ]);
    expect(score).toBeCloseTo(11 / 3, 12);
  });

  it("accepts decimal scores only for inventory questions", () => {
    expect(() => calculateTypeScore([{ questionId: "q1", scores: [4, 2.33] }])).toThrow(RangeError);
    expect(calculateTypeScore([{ questionId: "q1", scores: [4, 2.5], decimalScore: true }])).toBe(3.25);
    expect(() => calculateTypeScore([{ questionId: "q1", scores: [5.5], decimalScore: true }])).toThrow(RangeError);
  });

  it.each([0, 6, 2.5, Number.NaN])("rejects score %s", (value) => {
    expect(() => calculateTypeScore([{ questionId: "q1", scores: [value] }])).toThrow(RangeError);
  });

  it.each([0, -1, Number.POSITIVE_INFINITY, Number.NaN])("rejects question weight %s", (weight) => {
    expect(() => calculateTypeScore([{ questionId: "q1", scores: [3], weight }])).toThrow(
      RangeError
    );
  });

  it("rejects the same question twice", () => {
    expect(() =>
      calculateTypeScore([
        { questionId: "q1", scores: [3] },
        { questionId: "q1", scores: [4] },
      ])
    ).toThrow("q1");
  });
});

describe("calculateOverallScore", () => {
  const weights = [
    { typeId: "teammate", weight: 50 },
    { typeId: "mentor", weight: 30 },
    { typeId: "self", weight: 20 },
  ];

  it("combines type scores with the program team's weights (AC3)", () => {
    // 4 × 0.5 + 3.5 × 0.3 + 4.5 × 0.2 = 3.95
    const result = calculateOverallScore({ teammate: 4, mentor: 3.5, self: 4.5 }, weights);

    expect(result.status).toBe("scored");
    if (result.status !== "scored") return;
    expect(result.score).toBeCloseTo(3.95, 12);
    expect(formatScore(result.score)).toBe("4,0");
  });

  it("keeps the exact value; only the display is rounded (AC5)", () => {
    const result = calculateOverallScore({ teammate: 3.65 }, [{ typeId: "teammate", weight: 100 }]);

    expect(result).toEqual({ status: "scored", score: 3.65 });
    expect(formatScore(3.65)).toBe("3,7");
  });

  it("gives no overall score and lists the types without scores (AC4)", () => {
    const result = calculateOverallScore({ teammate: 4, mentor: null }, weights);

    expect(result).toEqual({ status: "missingData", missingTypeIds: ["mentor", "self"] });
  });

  it.each(["constructor", "toString", "__proto__"])(
    "treats a built-in property name (%s) as a missing type, not as a score",
    (typeId) => {
      const result = calculateOverallScore({ teammate: 4 }, [
        { typeId: "teammate", weight: 50 },
        { typeId, weight: 50 },
      ]);

      expect(result).toEqual({ status: "missingData", missingTypeIds: [typeId] });
    }
  );

  it("ignores types that are not part of the calculation", () => {
    const result = calculateOverallScore(
      { teammate: 4, baseline_inventory: null },
      [{ typeId: "teammate", weight: 100 }]
    );

    expect(result).toEqual({ status: "scored", score: 4 });
  });

  it("accepts decimal weights that add up to 100", () => {
    const result = calculateOverallScore({ a: 3, b: 3, c: 3 }, [
      { typeId: "a", weight: 33.3 },
      { typeId: "b", weight: 33.3 },
      { typeId: "c", weight: 33.4 },
    ]);

    expect(result.status).toBe("scored");
    if (result.status !== "scored") return;
    expect(result.score).toBeCloseTo(3, 12);
  });

  it.each([
    ["do not add up to 100", [{ typeId: "teammate", weight: 60 }]],
    ["are empty", []],
    ["contain zero", [{ typeId: "teammate", weight: 100 }, { typeId: "self", weight: 0 }]],
    ["contain a negative value", [{ typeId: "teammate", weight: 110 }, { typeId: "self", weight: -10 }]],
    ["repeat a type", [{ typeId: "teammate", weight: 50 }, { typeId: "teammate", weight: 50 }]],
  ])("rejects weights that %s", (_case, badWeights) => {
    expect(() => calculateOverallScore({ teammate: 4, self: 4 }, badWeights)).toThrow(RangeError);
  });

  it.each([0.5, 5.5, Number.NaN])("rejects type score %s", (score) => {
    expect(() => calculateOverallScore({ teammate: score }, [{ typeId: "teammate", weight: 100 }])).toThrow(
      RangeError
    );
  });
});

describe("calculateOverallScore — bounds (KAT 1 puan tutarsızlığı)", () => {
  it("never lies outside the lowest and highest included type score", () => {
    // Demo verisindeki tür puanları: öz 3,1 · akran 3,8 · mentor 3,4 · teknik 3,3.
    const typeScores = { self: 3.1, teammate: 3.8, mentor: 3.4, technical: 3.3 };
    const weightSets = [
      [
        { typeId: "self", weight: 10 },
        { typeId: "teammate", weight: 40 },
        { typeId: "mentor", weight: 30 },
        { typeId: "technical", weight: 20 },
      ],
      [
        { typeId: "teammate", weight: 60 },
        { typeId: "mentor", weight: 40 },
      ],
      [{ typeId: "teammate", weight: 100 }],
    ];

    for (const weights of weightSets) {
      const result = calculateOverallScore(typeScores, weights);
      expect(result.status).toBe("scored");
      if (result.status !== "scored") continue;
      const included = weights.map((w) => typeScores[w.typeId as keyof typeof typeScores]);
      expect(result.score).toBeGreaterThanOrEqual(Math.min(...included) - 1e-9);
      expect(result.score).toBeLessThanOrEqual(Math.max(...included) + 1e-9);
      // 4,4 gibi en yüksek türden büyük bir genel puan bu hesaptan çıkamaz.
      expect(result.score).toBeLessThan(4.4);
    }
  });
});
