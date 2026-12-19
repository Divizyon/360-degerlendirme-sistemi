import { describe, expect, it } from "vitest";

import { inventoryScores, inventorySources, isExternalEvaluationType, technicalScores } from "./external-type-scores";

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

describe("inventorySources (karar #94)", () => {
  it("returns the chosen period of each inventory type; a type without one is left out", () => {
    expect(
      inventorySources([
        { evaluation_type: "baseline_inventory", source_period_id: "inv-b" },
        { evaluation_type: "end_inventory", source_period_id: null },
        { evaluation_type: "self", source_period_id: "x" },
      ]),
    ).toEqual([{ kind: "baseline_inventory", sourcePeriodId: "inv-b" }]);
  });
});

describe("inventoryScores (rev25b)", () => {
  const row = (
    participant_id: string,
    baseline_period_id: string | null,
    baseline_score: number | null,
    end_period_id: string | null = null,
    end_score: number | null = null,
  ) => ({ participant_id, baseline_period_id, baseline_score, end_period_id, end_score });

  it("averages the participant's section scores of the chosen period (equal weight per section)", () => {
    const rows = [row("p1", "inv-b", 3), row("p1", "inv-b", 4.5), row("p1", "inv-b", null), row("p2", "inv-b", 2)];
    expect(inventoryScores("baseline_inventory", "inv-b", rows)).toEqual([
      { participantId: "p1", type: "baseline_inventory", score: 3.75, sourcePeriodId: "inv-b" },
      { participantId: "p2", type: "baseline_inventory", score: 2, sourcePeriodId: "inv-b" },
    ]);
  });

  it("uses only the chosen period and the score of its own kind", () => {
    const rows = [row("p1", "other", 5), row("p1", "inv-b", 1, "inv-e", 4), row("p2", "inv-b", 2, "inv-e", null)];
    expect(inventoryScores("end_inventory", "inv-e", rows)).toEqual([
      { participantId: "p1", type: "end_inventory", score: 4, sourcePeriodId: "inv-e" },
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
