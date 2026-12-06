import { describe, expect, it } from "vitest";

import { findScoreLevelId, type ScoreLevel } from "./score-levels";

const levels: ScoreLevel[] = [
  { id: "low", label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
  { id: "mid", label: "Beklenen", minScore: 3, maxScore: 3.99 },
  { id: "high", label: "Güçlü", minScore: 4, maxScore: 5 },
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
      { id: "a", label: "A", minScore: 2, maxScore: 3 },
      { id: "b", label: "B", minScore: 3, maxScore: 4 },
    ];

    expect(findScoreLevelId(3, overlapping)).toBe("b");
  });
});
