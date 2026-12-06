import { describe, expect, it } from "vitest";

import type { CompetencyResult } from "./calculate-results";
import { toParticipantResultRows } from "./result-rows";
import type { ScoreLevel } from "./score-levels";

const levels: ScoreLevel[] = [
  { id: "mid", label: "Beklenen", minScore: 3, maxScore: 3.99 },
  { id: "high", label: "Güçlü", minScore: 4, maxScore: 5 },
];

const options = { periodId: "per1", levels };

function result(overrides: Partial<CompetencyResult>): CompetencyResult {
  return {
    participantId: "p1",
    competencyId: "c1",
    relation: "teammate",
    score: 4,
    status: "scored",
    formCount: 3,
    ...overrides,
  };
}

describe("toParticipantResultRows", () => {
  it("writes one row per competency and relation, without rater identities", () => {
    expect(toParticipantResultRows([result({})], options)).toEqual([
      {
        period_id: "per1",
        participant_id: "p1",
        competency_id: "c1",
        rater_type: "teammate",
        avg_score: 4,
        rater_count: 3,
        hidden_by_threshold: false,
        level_id: "high",
      },
    ]);
  });

  it("rounds to two decimals and picks the level from the stored score", () => {
    const [row] = toParticipantResultRows([result({ score: 3.996 })], options);

    expect(row.avg_score).toBe(4);
    expect(row.level_id).toBe("high");
  });

  it("hides an anonymous result with fewer than 3 raters", () => {
    const rows = toParticipantResultRows(
      [
        result({ relation: "teammate", formCount: 2 }),
        result({ relation: "mentor", formCount: 1 }),
        result({ relation: "program_team", formCount: 2 }),
      ],
      options,
    );

    expect(rows.map((r) => r.hidden_by_threshold)).toEqual([true, true, true]);
  });

  it("shows an anonymous result with exactly 3 raters", () => {
    const [row] = toParticipantResultRows([result({ relation: "teammate", formCount: 3 })], options);

    expect(row.hidden_by_threshold).toBe(false);
  });

  it("never hides the self evaluation: it is not anonymous", () => {
    const [row] = toParticipantResultRows([result({ relation: "self", formCount: 1 })], options);

    expect(row.hidden_by_threshold).toBe(false);
    expect(row.avg_score).toBe(4);
  });

  it("keeps results without a score as empty rows, not zero", () => {
    const rows = toParticipantResultRows(
      [
        result({ relation: "mentor", score: null, status: "noEvaluation", formCount: 0 }),
        result({ relation: "self", score: null, status: "noScore", formCount: 0 }),
      ],
      options,
    );

    expect(rows.map((r) => [r.rater_type, r.avg_score, r.rater_count, r.hidden_by_threshold, r.level_id])).toEqual([
      ["mentor", null, 0, false, null],
      ["self", null, 0, false, null],
    ]);
  });
});
