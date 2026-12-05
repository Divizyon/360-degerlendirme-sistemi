import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  EVALUATION_TYPES,
  EVALUATION_TYPE_LABELS,
  evaluationWeightsSchema,
} from "./schemas";

const validInput = {
  weights: [
    { typeId: "peer", weight: 50 },
    { typeId: "mentor", weight: 30 },
    { typeId: "self", weight: 20 },
  ],
};

function errors(input: unknown) {
  const result = evaluationWeightsSchema.safeParse(input);
  if (result.success) return null;
  return z.flattenError(result.error);
}

describe("EVALUATION_TYPES (AC1)", () => {
  it("lists the six evaluation types", () => {
    expect(EVALUATION_TYPES).toEqual([
      "peer",
      "mentor",
      "self",
      "baselineInventory",
      "endInventory",
      "technical",
    ]);
  });

  it("has a Turkish label for every type", () => {
    expect(EVALUATION_TYPE_LABELS).toEqual({
      peer: "Akran",
      mentor: "Mentor",
      self: "Öz değerlendirme",
      baselineInventory: "Başlangıç envanteri",
      endInventory: "Bitiş envanteri",
      technical: "Teknik değerlendirme",
    });
  });
});

describe("evaluationWeightsSchema", () => {
  it("accepts weights that add up to 100 (AC3, AC4, AC5)", () => {
    expect(evaluationWeightsSchema.parse(validInput)).toEqual(validInput);
  });

  it("accepts a single type with 100", () => {
    const input = { weights: [{ typeId: "technical", weight: 100 }] };
    expect(evaluationWeightsSchema.parse(input)).toEqual(input);
  });

  it("accepts decimal weights that add up to 100", () => {
    const input = {
      weights: [
        { typeId: "peer", weight: 33.3 },
        { typeId: "mentor", weight: 33.3 },
        { typeId: "self", weight: 33.4 },
      ],
    };
    expect(evaluationWeightsSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    [90, [{ typeId: "peer", weight: 60 }, { typeId: "self", weight: 30 }]],
    [110, [{ typeId: "peer", weight: 60 }, { typeId: "self", weight: 50 }]],
  ])("rejects a total of %s and shows the current total (AC5)", (total, weights) => {
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      `Ağırlıkların toplamı %100 olmalıdır (şu an %${total}).`,
    ]);
  });

  it("writes a decimal total with a Turkish comma", () => {
    const weights = [
      { typeId: "peer", weight: 50.5 },
      { typeId: "self", weight: 40 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Ağırlıkların toplamı %100 olmalıdır (şu an %90,5).",
    ]);
  });

  it.each([[[]], [undefined]])("requires at least one type: %j (AC3)", (weights) => {
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "En az bir değerlendirme türü seçin.",
    ]);
  });

  it("rejects an unknown type", () => {
    const result = evaluationWeightsSchema.safeParse({
      weights: [{ typeId: "directorate", weight: 100 }],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.message)).toContain(
      "Geçersiz değerlendirme türü."
    );
  });

  it.each([0, -10, 101, Number.NaN])("rejects weight %s", (weight) => {
    const result = evaluationWeightsSchema.safeParse({
      weights: [{ typeId: "peer", weight }],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.message)).toContain(
      "Ağırlık 0'dan büyük, en fazla 100 olmalıdır."
    );
  });

  it("rejects the same type twice (AC4)", () => {
    const weights = [
      { typeId: "peer", weight: 50 },
      { typeId: "peer", weight: 50 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Aynı değerlendirme türü birden fazla kez seçilemez.",
    ]);
  });

  it("reports a duplicate and a wrong total together", () => {
    const weights = [
      { typeId: "peer", weight: 50 },
      { typeId: "peer", weight: 20 },
    ];
    expect(errors({ weights })?.fieldErrors.weights).toEqual([
      "Aynı değerlendirme türü birden fazla kez seçilemez.",
      "Ağırlıkların toplamı %100 olmalıdır (şu an %70).",
    ]);
  });
});
