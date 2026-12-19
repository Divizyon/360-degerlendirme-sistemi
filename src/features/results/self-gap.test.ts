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

describe("participantSelfGapLabel (AC3, AC4)", () => {
  const base = { selfScore: 5, peerScore: 3, mentorScore: 3, typeWeights: WEIGHTS };

  it("shows the label when at least 3 peers rated", () => {
    expect(participantSelfGapLabel({ ...base, peerRaterCount: 3, peerHidden: false })).toBe("blindSpot");
  });

  it("hides the label when fewer than 3 peers rated, without falling back to mentor only", () => {
    expect(participantSelfGapLabel({ ...base, peerRaterCount: 2, peerHidden: false })).toBeNull();
    expect(participantSelfGapLabel({ ...base, peerRaterCount: 0, peerScore: null, peerHidden: false })).toBeNull();
  });

  it("hides the label when the peer score is hidden by the threshold", () => {
    expect(participantSelfGapLabel({ ...base, peerRaterCount: 5, peerHidden: true })).toBeNull();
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
  const base = { selfScore: 5, peerScore: 5, mentorScore: 5, typeWeights: weights, peerRaterCount: 3, peerHidden: false };

  it("returns aligned when the gap is computed and under the threshold", () => {
    expect(participantSelfGapStatus(base)).toBe("aligned");
    expect(participantSelfGapLabel(base)).toBeNull();
  });

  it("keeps the labels for large gaps", () => {
    expect(participantSelfGapStatus({ ...base, peerScore: 3, mentorScore: 3 })).toBe("blindSpot");
    expect(participantSelfGapStatus({ ...base, selfScore: 2 })).toBe("hiddenStrength");
  });

  it("returns null when the gap cannot be shown", () => {
    expect(participantSelfGapStatus({ ...base, peerRaterCount: 2 })).toBeNull();
    expect(participantSelfGapStatus({ ...base, peerHidden: true })).toBeNull();
    expect(participantSelfGapStatus({ ...base, selfScore: null })).toBeNull();
    expect(participantSelfGapStatus({ ...base, peerScore: null, mentorScore: null })).toBeNull();
  });
});
