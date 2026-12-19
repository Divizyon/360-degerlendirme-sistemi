import { describe, expect, it } from "vitest";

import { inventoryScores, isExternalEvaluationType, technicalScores } from "./external-type-scores";

describe("technicalScores (rev25b)", () => {
  it("keeps only 1–5 scores; empty or out of range counts as missing, never 0", () => {
    expect(
      technicalScores([
        { participant_id: "p1", technical_score: 4.25 },
        { participant_id: "p2", technical_score: null },
        { participant_id: "p3", technical_score: 0 },
      ]),
    ).toEqual([{ participantId: "p1", type: "technical", score: 4.25, sourcePeriodId: null }]);
  });
});

describe("inventoryScores (rev25b)", () => {
  const row = (participant_id: string, period_id: string, score: number | null, iteration_id: number | null, ends_at: string) => ({
    participant_id,
    period_id,
    score,
    iteration_id,
    ends_at,
  });

  it("prefers the inventory period of the same iteration", () => {
    const rows = [row("p1", "inv-old", 3, 1, "2026-10-01"), row("p1", "inv-it2", 4, 2, "2026-09-01")];
    expect(inventoryScores("baseline_inventory", rows, 2)).toEqual([
      { participantId: "p1", type: "baseline_inventory", score: 4, sourcePeriodId: "inv-it2" },
    ]);
  });

  it("otherwise takes the one that ended last, with a stable tie-break", () => {
    const rows = [
      row("p1", "b", 3, null, "2026-10-01"),
      row("p1", "a", 2, null, "2026-10-01"),
      row("p1", "c", 5, null, "2026-08-01"),
      row("p2", "a", null, null, "2026-10-01"),
    ];
    expect(inventoryScores("end_inventory", rows, 7)).toEqual([
      { participantId: "p1", type: "end_inventory", score: 2, sourcePeriodId: "a" },
    ]);
  });

  it("knows which types come from outside the period's answers", () => {
    expect(["technical", "baseline_inventory", "end_inventory", "self"].map(isExternalEvaluationType)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});
