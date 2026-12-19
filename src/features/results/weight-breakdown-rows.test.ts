import { describe, expect, it } from "vitest";

import { buildWeightBreakdown, formatWeight, type BreakdownTypeScore } from "./weight-breakdown-rows";

const WEIGHTS = [
  { typeId: "mentor", weight: 40 },
  { typeId: "self", weight: 20 },
  { typeId: "teammate", weight: 40 },
];

const SCORES: BreakdownTypeScore[] = [
  { type: "self", status: "scored", score: 5 },
  { type: "teammate", status: "scored", score: 4.7 },
  { type: "mentor", status: "scored", score: 4.8 },
  { type: "baseline_inventory", status: "scored", score: 3.2 },
  { type: "technical", status: "scored", score: 4 },
];

describe("buildWeightBreakdown", () => {
  it("lists weighted types in display order, then the types that do not count", () => {
    const breakdown = buildWeightBreakdown(SCORES, WEIGHTS);

    expect(breakdown?.rows.map((row) => [row.kind, row.type])).toEqual([
      ["included", "self"],
      ["included", "teammate"],
      ["included", "mentor"],
      ["excluded", "technical"],
      ["excluded", "baseline_inventory"],
      ["excluded", "end_inventory"],
    ]);
    expect(breakdown?.rows[5]).toEqual({ kind: "excluded", type: "end_inventory", label: "Bitiş envanteri", score: null });
    expect(breakdown?.rows[0]).toEqual({
      kind: "included",
      type: "self",
      label: "Öz değerlendirme",
      weight: 20,
      score: { status: "scored", value: 5 },
    });
    expect(breakdown?.rows[4]).toEqual({
      kind: "excluded",
      type: "baseline_inventory",
      label: "Başlangıç envanteri",
      score: 3.2,
    });
    expect(breakdown?.peerHidden).toBe(false);
    expect(breakdown?.hasMissing).toBe(false);
  });

  it("never passes on a hidden peer score and keeps its weight (no redistribution)", () => {
    const breakdown = buildWeightBreakdown(
      [
        { type: "self", status: "scored", score: 5 },
        { type: "teammate", status: "hidden" },
        { type: "mentor", status: "scored", score: 4.8 },
      ],
      WEIGHTS,
    );

    const peer = breakdown?.rows.find((row) => row.type === "teammate");
    expect(peer).toEqual({
      kind: "included",
      type: "teammate",
      label: "Akran değerlendirmesi",
      weight: 40,
      score: { status: "hidden" },
    });
    expect(JSON.stringify(peer)).not.toContain("4.7");
    expect(breakdown?.peerHidden).toBe(true);
  });

  it("marks a weighted type without a score as missing", () => {
    const breakdown = buildWeightBreakdown([{ type: "self", status: "scored", score: 5 }], WEIGHTS);

    expect(breakdown?.rows.find((row) => row.type === "mentor")).toMatchObject({ score: { status: "missing" } });
    expect(breakdown?.hasMissing).toBe(true);
  });

  it("shows nothing when the weights are not a full set", () => {
    expect(buildWeightBreakdown(SCORES, null)).toBeNull();
    expect(buildWeightBreakdown(SCORES, [])).toBeNull();
    // Only peer and mentor (what get_my_self_gap_weights returns today): 80, not 100.
    expect(
      buildWeightBreakdown(SCORES, [
        { typeId: "teammate", weight: 40 },
        { typeId: "mentor", weight: 40 },
      ]),
    ).toBeNull();
    expect(buildWeightBreakdown(SCORES, [{ typeId: "self", weight: 100 }, { typeId: "self", weight: 0 }])).toBeNull();
    expect(buildWeightBreakdown(SCORES, [{ typeId: "self", weight: Number.NaN }])).toBeNull();
  });

  it("counts technical and inventory types when they are weighted (decision #91)", () => {
    const breakdown = buildWeightBreakdown(SCORES, [
      { typeId: "self", weight: 20 },
      { typeId: "teammate", weight: 30 },
      { typeId: "mentor", weight: 30 },
      { typeId: "technical", weight: 20 },
    ]);
    expect(breakdown?.rows.filter((row) => row.kind === "included").map((row) => row.type)).toEqual([
      "self",
      "teammate",
      "mentor",
      "technical",
    ]);
    expect(breakdown?.rows.filter((row) => row.kind === "excluded").map((row) => row.type)).toEqual([
      "baseline_inventory",
      "end_inventory",
    ]);
  });

  it("accepts decimal weights that add up to 100", () => {
    const breakdown = buildWeightBreakdown(SCORES, [
      { typeId: "self", weight: 33.3 },
      { typeId: "teammate", weight: 33.3 },
      { typeId: "mentor", weight: 33.4 },
    ]);
    expect(breakdown).not.toBeNull();
  });
});

describe("formatWeight", () => {
  it("writes Turkish percent", () => {
    expect(formatWeight(20)).toBe("%20");
    expect(formatWeight(33.3)).toBe("%33,3");
  });
});
