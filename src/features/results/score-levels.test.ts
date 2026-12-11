import { describe, expect, it } from "vitest";

import { findScoreLevelId, findScoreLevelIdForRelation, type ScoreLevel } from "./score-levels";

const levels: ScoreLevel[] = [
  { id: "low", label: "Gelişmeli", minScore: 1, maxScore: 2.99, raterType: null },
  { id: "mid", label: "Beklenen", minScore: 3, maxScore: 3.99, raterType: null },
  { id: "high", label: "Güçlü", minScore: 4, maxScore: 5, raterType: null },
];

describe("findScoreLevelId", () => {
  it.each([
    [1, "low"],
    [2.99, "low"],
    [3, "mid"],
    [3.5, "mid"],
    [4, "high"],
    [5, "high"],
  ])("puts %s in %s (limits included)", (score, id) => {
    expect(findScoreLevelId(score, levels)).toBe(id);
  });

  it("returns null when there is no score or no matching level", () => {
    expect(findScoreLevelId(null, levels)).toBeNull();
    expect(findScoreLevelId(2.995, levels)).toBeNull();
    expect(findScoreLevelId(4, [])).toBeNull();
  });

  it("picks the higher level when two levels share a limit", () => {
    const overlapping: ScoreLevel[] = [
      { id: "a", label: "A", minScore: 2, maxScore: 3, raterType: null },
      { id: "b", label: "B", minScore: 3, maxScore: 4, raterType: null },
    ];

    expect(findScoreLevelId(3, overlapping)).toBe("b");
  });
});

describe("findScoreLevelIdForRelation", () => {
  const mixedLevels: ScoreLevel[] = [
    ...levels,
    { id: "self-low", label: "Öz Gelişmeli", minScore: 1, maxScore: 3.49, raterType: "self" },
    { id: "self-high", label: "Öz Güçlü", minScore: 3.5, maxScore: 5, raterType: "self" },
    { id: "mentor-only", label: "Mentor Üst", minScore: 4.5, maxScore: 5, raterType: "mentor" },
  ];

  it("uses the type's own list when non-empty (self/teammate/mentor)", () => {
    expect(findScoreLevelIdForRelation(3.5, mixedLevels, "self")).toBe("self-high");
    expect(findScoreLevelIdForRelation(3.49, mixedLevels, "self")).toBe("self-low");
  });

  it("does not fall back to the general list when the type has its own list with a gap", () => {
    expect(findScoreLevelIdForRelation(4, mixedLevels, "mentor")).toBeNull();
    expect(findScoreLevelIdForRelation(4.5, mixedLevels, "mentor")).toBe("mentor-only");
  });

  it("falls back to the general list when the type has no rules of its own", () => {
    expect(findScoreLevelIdForRelation(3.5, mixedLevels, "teammate")).toBe("mid");
    expect(findScoreLevelIdForRelation(4, mixedLevels, "teammate")).toBe("high");
  });

  it("uses the general list for program_team, member_to_* and null relations", () => {
    expect(findScoreLevelIdForRelation(3.5, mixedLevels, "program_team")).toBe("mid");
    expect(findScoreLevelIdForRelation(3.5, mixedLevels, "member_to_mentor")).toBe("mid");
    expect(findScoreLevelIdForRelation(3.5, mixedLevels, null)).toBe("mid");
  });

  it("returns null when score is null regardless of relation", () => {
    expect(findScoreLevelIdForRelation(null, mixedLevels, "self")).toBeNull();
    expect(findScoreLevelIdForRelation(null, mixedLevels, "teammate")).toBeNull();
  });

  // Tech Lead (#117 incelemesi): tür listesi olmayan dönemde sonuç US 5.2.2 öncesiyle aynı kalmalı.
  // Eski davranış: seviye, dönemin bütün (genel) listesinden findScoreLevelId ile seçiliyordu.
  it("regression: with only a general list, results match pre-US 5.2.2 behavior for every relation", () => {
    const scores = [null, 1, 2.5, 2.99, 2.995, 3, 3.5, 3.99, 4, 4.5, 5, 0.5, 5.5];
    const relations = ["self", "teammate", "mentor", "program_team", "member_to_mentor", null] as const;

    for (const raterType of relations) {
      for (const score of scores) {
        expect(findScoreLevelIdForRelation(score, levels, raterType)).toBe(findScoreLevelId(score, levels));
      }
    }

    expect(findScoreLevelIdForRelation(3.5, levels, "self")).toBe("mid");
    expect(findScoreLevelIdForRelation(4, levels, "teammate")).toBe("high");
    expect(findScoreLevelIdForRelation(2.99, levels, "mentor")).toBe("low");
  });
});
