import { describe, expect, it } from "vitest";

import type { CompetencyResult } from "./calculate-results";
import { toParticipantResultRows } from "./result-rows";
import type { ScoreLevel } from "./score-levels";

const levels: ScoreLevel[] = [
  { id: "mid", label: "Beklenen", minScore: 3, maxScore: 3.99, raterType: null },
  { id: "high", label: "Güçlü", minScore: 4, maxScore: 5, raterType: null },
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
        rater_id: null,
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

  it.each([1, 2])("hides a peer result with %s raters (fewer than 3)", (formCount) => {
    const [row] = toParticipantResultRows([result({ relation: "teammate", formCount })], options);

    expect(row.hidden_by_threshold).toBe(true);
  });

  it("never hides mentor and program team results: they can be a single person", () => {
    const rows = toParticipantResultRows(
      [
        result({ relation: "mentor", formCount: 1 }),
        result({ relation: "program_team", formCount: 1 }),
      ],
      options,
    );

    expect(rows.map((r) => [r.rater_type, r.hidden_by_threshold, r.avg_score])).toEqual([
      ["mentor", false, 4],
      ["program_team", false, 4],
    ]);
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

  it("writes the rater of a mentor's own result and never hides it", () => {
    const [row] = toParticipantResultRows(
      [result({ relation: "mentor", raterId: "m1", formCount: 1 })],
      options,
    );

    expect(row).toMatchObject({ rater_type: "mentor", rater_id: "m1", rater_count: 1, hidden_by_threshold: false });
  });

  it("picks type-specific levels per relation and falls back to general when a type has none", () => {
    const typedLevels: ScoreLevel[] = [
      { id: "gen-mid", label: "Genel Orta", minScore: 3, maxScore: 3.99, raterType: null },
      { id: "self-high", label: "Öz Yüksek", minScore: 3.5, maxScore: 5, raterType: "self" },
      { id: "peer-low", label: "Akran Düşük", minScore: 1, maxScore: 3.75, raterType: "teammate" },
    ];

    const rows = toParticipantResultRows(
      [
        result({ relation: "self", score: 3.6, formCount: 1 }),
        result({ relation: "teammate", score: 3.6, formCount: 3 }),
        result({ relation: "mentor", score: 3.6, formCount: 1 }),
        result({ relation: "program_team", score: 3.6, formCount: 1 }),
      ],
      { periodId: "per1", levels: typedLevels },
    );

    expect(rows.map((r) => [r.rater_type, r.level_id])).toEqual([
      ["self", "self-high"],
      ["teammate", "peer-low"],
      ["mentor", "gen-mid"],
      ["program_team", "gen-mid"],
    ]);
  });
});
