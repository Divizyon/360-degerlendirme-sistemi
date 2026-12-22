import { describe, expect, it } from "vitest";

import { calculateSelfGap, formatSelfGap, participantSelfGapLabel, participantSelfGapStatus } from "./self-gap";

const WEIGHTS = [
  { typeId: "teammate", weight: 60 },
  { typeId: "mentor", weight: 40 },
];

describe("calculateSelfGap (US 3.1.3, T3.1.3-1)", () => {
  it("compares self with the weighted average of peer and mentor (AC1)", () => {
    // (3,0 × 60 + 4,0 × 40) / 100 = 3,4
    const result = calculateSelfGap({ selfScore: 4.5, peerScore: 3, mentorScore: 4, typeWeights: WEIGHTS });

    expect(result?.comparisonScore).toBeCloseTo(3.4);
    expect(result?.gap).toBe(1.1);
    expect(result?.label).toBe("blindSpot");
  });

  it("labels a gap of exactly +1,0 as blind spot and −1,0 as hidden strength (AC2)", () => {
    expect(calculateSelfGap({ selfScore: 4, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS })?.label).toBe(
      "blindSpot",
    );
    expect(calculateSelfGap({ selfScore: 2, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS })?.label).toBe(
      "hiddenStrength",
    );
  });

  it("does not miss the threshold because of floating point (4,33 − 3,33)", () => {
    const result = calculateSelfGap({ selfScore: 4.33, peerScore: 3.33, mentorScore: 3.33, typeWeights: WEIGHTS });

    expect(result?.gap).toBe(1);
    expect(result?.label).toBe("blindSpot");
  });

  it("shows no label below 1,0 (AC2)", () => {
    const result = calculateSelfGap({ selfScore: 3.99, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS });

    expect(result?.gap).toBe(0.99);
    expect(result?.label).toBeNull();
  });

  it("uses only the remaining type when one has no score", () => {
    const result = calculateSelfGap({ selfScore: 5, peerScore: null, mentorScore: 4, typeWeights: WEIGHTS });

    expect(result?.comparisonScore).toBe(4);
    expect(result?.label).toBe("blindSpot");
  });

  it("uses only the remaining type when one has no weight", () => {
    const result = calculateSelfGap({
      selfScore: 2,
      peerScore: 3,
      mentorScore: 5,
      typeWeights: [{ typeId: "teammate", weight: 100 }],
    });

    expect(result?.comparisonScore).toBe(3);
    expect(result?.label).toBe("hiddenStrength");
  });

  it("ignores self and program team weights", () => {
    const result = calculateSelfGap({
      selfScore: 4,
      peerScore: 3,
      mentorScore: 3,
      typeWeights: [
        { typeId: "self", weight: 50 },
        { typeId: "teammate", weight: 25 },
        { typeId: "mentor", weight: 25 },
      ],
    });

    expect(result?.comparisonScore).toBe(3);
  });

  it("returns null without a self score or without any weighted outside score", () => {
    expect(calculateSelfGap({ selfScore: null, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS })).toBeNull();
    expect(calculateSelfGap({ selfScore: 4, peerScore: null, mentorScore: null, typeWeights: WEIGHTS })).toBeNull();
    expect(calculateSelfGap({ selfScore: 4, peerScore: 3, mentorScore: 3, typeWeights: [] })).toBeNull();
  });
});

describe("participantSelfGapLabel (AC4; akran sayısı şartı yok, PO 22 Aralık 2026)", () => {
  const base = { selfScore: 5, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS };

  it("shows the label whatever the number of peers (1, 2 or more)", () => {
    // Akran sayısı girdide yok: 1 akranlı puan da 3 akranlı puan gibi etikete girer.
    expect(participantSelfGapLabel(base)).toBe("blindSpot");
    expect(participantSelfGapLabel({ ...base, selfScore: 1.5 })).toBe("hiddenStrength");
  });

  it("shows no label when there is no peer score at all (0 peers), even if mentor alone would give one", () => {
    // Taha, 22 Aralık 2026: akran puanı hiç yoksa etiket yok; yalnız mentorla etiket gösterilmez.
    expect(participantSelfGapLabel({ ...base, peerScore: null })).toBeNull();
    expect(participantSelfGapLabel({ ...base, selfScore: 1, peerScore: null })).toBeNull();
    // Program ekibinin gördüğü fark (calculateSelfGap) ise mentorla hesaplanmaya devam eder.
    expect(calculateSelfGap({ ...base, peerScore: null })?.label).toBe("blindSpot");
  });

  it("treats a non-finite peer score (undefined, NaN, Infinity) like no peer score", () => {
    const invalid = [undefined, Number.NaN, Number.POSITIVE_INFINITY] as unknown as (number | null)[];
    for (const peerScore of invalid) {
      expect(participantSelfGapLabel({ ...base, peerScore })).toBeNull();
      expect(participantSelfGapStatus({ ...base, peerScore })).toBeNull();
    }
  });

  it("shows the label from the peer score alone when there is no mentor score", () => {
    // öz 5 · akran 3 · mentor yok → karşılaştırma 3, fark +2
    expect(participantSelfGapLabel({ ...base, mentorScore: null })).toBe("blindSpot");
    expect(participantSelfGapLabel({ ...base, selfScore: 1, mentorScore: null })).toBe("hiddenStrength");
    expect(participantSelfGapStatus({ ...base, selfScore: 3, mentorScore: null })).toBe("aligned");
  });

  it("shows the label when a peer score exists but the peer type has no weight (mentor carries the weight)", () => {
    // Akran puanı var ama ağırlık listesinde akran yok: kural akran PUANINA bakar, hesap mentorla yapılır.
    const mentorOnlyWeights = [{ typeId: "mentor", weight: 40 }];
    expect(participantSelfGapLabel({ ...base, typeWeights: mentorOnlyWeights })).toBe("blindSpot");
  });

  it("shows no label without a self score or without any outside score", () => {
    expect(participantSelfGapLabel({ ...base, selfScore: null })).toBeNull();
    expect(participantSelfGapLabel({ ...base, peerScore: null, mentorScore: null })).toBeNull();
  });
});

describe("formatSelfGap", () => {
  it("formats with sign and one decimal", () => {
    expect(formatSelfGap(1.24)).toBe("+1,2");
    expect(formatSelfGap(-0.5)).toBe("−0,5");
    expect(formatSelfGap(0.02)).toBe("0,0");
  });
});

describe("participantSelfGapStatus (E1: Uyumlu)", () => {
  const weights = [
    { typeId: "teammate", weight: 40 },
    { typeId: "mentor", weight: 40 },
  ];
  const base = { selfScore: 5, peerScore: 5, mentorScore: 5, typeWeights: weights };

  it("returns aligned when the gap is computed and under the threshold", () => {
    expect(participantSelfGapStatus(base)).toBe("aligned");
    expect(participantSelfGapLabel(base)).toBeNull();
  });

  it("keeps the labels for large gaps", () => {
    expect(participantSelfGapStatus({ ...base, peerScore: 3, mentorScore: 3 })).toBe("blindSpot");
    expect(participantSelfGapStatus({ ...base, selfScore: 2 })).toBe("hiddenStrength");
  });

  it("returns null only when the gap cannot be worked out", () => {
    expect(participantSelfGapStatus({ ...base, selfScore: null })).toBeNull();
    expect(participantSelfGapStatus({ ...base, peerScore: null, mentorScore: null })).toBeNull();
  });

  it("returns null, not aligned, when there is no peer score even if mentor alone is aligned", () => {
    // öz 5 · mentor 5 → mentorla fark 0 olurdu; akran puanı yok, "Uyumlu" da gösterilmez.
    expect(participantSelfGapStatus({ ...base, peerScore: null })).toBeNull();
    expect(calculateSelfGap({ ...base, peerScore: null })).toMatchObject({ gap: 0, label: null });
  });
});
