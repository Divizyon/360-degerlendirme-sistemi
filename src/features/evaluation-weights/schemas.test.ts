import { describe, expect, it } from "vitest";
import { z } from "zod";

import { RELATION_LABELS, WEIGHT_RELATIONS, evaluationWeightsSchema } from "./schemas";

const validInput = {
  weights: [
    { relation: "peer", weight: 50 },
    { relation: "mentor", weight: 30 },
    { relation: "directorate", weight: 20 },
  ],
};

function errors(input: unknown) {
  const result = evaluationWeightsSchema.safeParse(input);
  if (result.success) return null;
  return z.flattenError(result.error);
}

describe("WEIGHT_RELATIONS", () => {
  it("lists the four relations that can be weighted (PO decision)", () => {
    expect(WEIGHT_RELATIONS).toEqual(["self", "peer", "mentor", "directorate"]);
  });

  it("has a Turkish label for every relation", () => {
    expect(RELATION_LABELS).toEqual({
      self: "Öz değerlendirme",
      peer: "Akran",
      mentor: "Mentor",
      directorate: "Program yürütücüsü",
    });
  });
});

describe("evaluationWeightsSchema", () => {
  it("accepts weights that add up to 100 (AC3, AC4, AC5)", () => {
    expect(evaluationWeightsSchema.parse(validInput)).toEqual(validInput);
  });

  it("leaves the self evaluation out unless it is chosen (optional)", () => {
    const relations = evaluationWeightsSchema.parse(validInput).weights.map((w) => w.relation);
    expect(relations).not.toContain("self");
  });

  it("accepts the self evaluation when it is chosen", () => {
    const input = {
      weights: [
        { relation: "self", weight: 10 },
        { relation: "peer", weight: 90 },
      ],
    };
    expect(evaluationWeightsSchema.parse(input)).toEqual(input);
  });

  it("accepts a single relation with 100", () => {
    const input = { weights: [{ relation: "peer", weight: 100 }] };
    expect(evaluationWeightsSchema.parse(input)).toEqual(input);
  });

  it("accepts decimal weights that add up to 100", () => {
    const input = {
      weights: [
        { relation: "peer", weight: 33.3 },
        { relation: "mentor", weight: 33.3 },
        { relation: "self", weight: 33.4 },
      ],
    };
    expect(evaluationWeightsSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    [90, [{ relation: "peer", weight: 60 }, { relation: "self", weight: 30 }]],
    [110, [{ relation: "peer", weight: 60 }, { relation: "self", weight: 50 }]],
  ])("rejects a total of %s and shows the current total (AC5)", (total, weights) => {
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      `Ağırlıkların toplamı %100 olmalıdır (şu an %${total}).`,
    ]);
  });

  it("writes a decimal total with a Turkish comma", () => {
    const weights = [
      { relation: "peer", weight: 50.5 },
      { relation: "self", weight: 40 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Ağırlıkların toplamı %100 olmalıdır (şu an %90,5).",
    ]);
  });

  it.each([[[]], [undefined]])("requires at least one relation: %j (AC3)", (weights) => {
    expect(errors({ weights })?.fieldErrors.weights).toEqual(["En az bir ilişki seçin."]);
  });

  it.each(["baselineInventory", "technical", "teammate"])("rejects an unknown relation: %s", (relation) => {
    const result = evaluationWeightsSchema.safeParse({ weights: [{ relation, weight: 100 }] });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.message)).toContain("Geçersiz ilişki.");
  });

  it.each([0, -10, 101, Number.NaN])("rejects weight %s", (weight) => {
    const result = evaluationWeightsSchema.safeParse({
      weights: [{ relation: "peer", weight }],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.message)).toContain(
      "Ağırlık 0'dan büyük, en fazla 100 olmalıdır."
    );
  });

  it("rejects the same relation twice (AC4)", () => {
    const weights = [
      { relation: "peer", weight: 50 },
      { relation: "peer", weight: 50 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Aynı ilişki birden fazla kez seçilemez.",
    ]);
  });

  it("reports a duplicate and a wrong total together", () => {
    const weights = [
      { relation: "peer", weight: 50 },
      { relation: "peer", weight: 20 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Aynı ilişki birden fazla kez seçilemez.",
      "Ağırlıkların toplamı %100 olmalıdır (şu an %70).",
    ]);
  });
});
