import { describe, expect, it } from "vitest";

import { parseRoundSiblings, withRound } from "./period-round-siblings";

describe("period round siblings (Efe, 21 Ara)", () => {
  const rows = [
    { id: "a", sprint_id: 3, team_id: 10, source: "system", round: 1 },
    { id: "b", sprint_id: 3, team_id: 10, source: "system", round: 2 },
    { id: "c", sprint_id: 3, team_id: 11, source: "system" },
    { id: "inv", sprint_id: 3, team_id: 10, source: "baseline_inventory", round: 1 },
    { broken: true },
  ];
  const siblings = parseRoundSiblings(rows);

  it("reads the rows; a missing round counts as 1 and broken rows are left out", () => {
    expect(siblings.map((item) => [item.id, item.round])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 1],
      ["inv", 1],
    ]);
    expect(parseRoundSiblings(null)).toEqual([]);
  });

  it("adds the round only when the same sprint, squad and type has more than one evaluation", () => {
    expect(withRound("Sprint 3 – A", "b", siblings)).toBe("Sprint 3 – A · 2. değerlendirme");
    expect(withRound("Sprint 3 – A", "a", siblings)).toBe("Sprint 3 – A · 1. değerlendirme");
    // Another squad, an inventory (another type) or an unknown period: the base label.
    expect(withRound("Sprint 3 – B", "c", siblings)).toBe("Sprint 3 – B");
    expect(withRound("Envanter", "inv", siblings)).toBe("Envanter");
    expect(withRound("Dönem", "missing", siblings)).toBe("Dönem");
  });
});
