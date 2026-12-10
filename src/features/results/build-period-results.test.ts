import { describe, expect, it } from "vitest";

import { buildPeriodResults, type PeriodResultsInput } from "./build-period-results";
import type { PeriodScoreRow } from "./period-scores";

function row(overrides: Partial<PeriodScoreRow>): PeriodScoreRow {
  return {
    participant_id: "p1",
    rater_type: "teammate",
    rater_key: "k1",
    competency_id: "c1",
    period_question_id: "q1",
    score: 4,
    ...overrides,
  };
}

function input(overrides: Partial<PeriodResultsInput> = {}): PeriodResultsInput {
  return {
    periodId: "per1",
    participantIds: ["p1"],
    scoreRows: [],
    questionWeights: new Map(),
    levels: [],
    typeWeights: [
      { typeId: "self", weight: 20 },
      { typeId: "teammate", weight: 50 },
      { typeId: "mentor", weight: 30 },
    ],
    ...overrides,
  };
}

const fullRows = [
  row({ rater_type: "self", rater_key: "s", score: 5 }),
  row({ rater_type: "teammate", rater_key: "t1", score: 4 }),
  row({ rater_type: "teammate", rater_key: "t2", score: 2 }),
  row({ rater_type: "teammate", rater_key: "t3", score: 3 }),
  row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", score: 4 }),
];

describe("buildPeriodResults", () => {
  it("writes type scores and the weighted overall score (T3.1.2-3)", () => {
    // öz 5 · akran (4 + 2 + 3) / 3 = 3 · mentor 4 → 5×0,2 + 3×0,5 + 4×0,3 = 3,7
    const { typeScores, overall } = buildPeriodResults(input({ scoreRows: fullRows }));

    expect(typeScores.map((t) => [t.evaluation_type, t.score])).toEqual([
      ["self", 5],
      ["teammate", 3],
      ["mentor", 4],
      [null, expect.closeTo(3.7, 10)],
    ]);
    expect(overall).toEqual([
      { participantId: "p1", overall: { status: "scored", score: expect.closeTo(3.7, 10) }, completedPeerCount: 3 },
    ]);
  });

  it("uses question weights in the type score", () => {
    // akran: q1 4 (ağırlık 3), q2 2 (ağırlık 1) → (12 + 2) / 4 = 3,5
    const { typeScores } = buildPeriodResults(
      input({
        scoreRows: [
          row({ period_question_id: "q1", score: 4 }),
          row({ period_question_id: "q2", score: 2 }),
        ],
        questionWeights: new Map([
          ["q1", 3],
          ["q2", 1],
        ]),
      }),
    );

    expect(typeScores.find((t) => t.evaluation_type === "teammate")?.score).toBe(3.5);
  });

  it("writes no overall row when a weighted type has no score, and lists what is missing", () => {
    const { typeScores, overall, periodResult } = buildPeriodResults(
      input({ scoreRows: [row({ rater_type: "teammate", score: 4 })] }),
    );

    expect(typeScores.some((t) => t.evaluation_type === null)).toBe(false);
    expect(overall[0].overall).toEqual({ status: "missingData", missingTypeIds: ["self", "mentor"] });
    // No valid overall score: total and average stay empty, never zero (AC8).
    expect(periodResult).toMatchObject({ total_score: null, average_score: null, scored_count: 0, unscored_count: 1 });
  });

  it("counts a participant without any answer as missing, not as zero", () => {
    const { participantResults, overall, periodResult } = buildPeriodResults(
      input({ participantIds: ["p1", "p2"], scoreRows: fullRows }),
    );
    // AC8: the sprint total is over scored participants; the missing one is counted apart.
    expect(periodResult).toEqual({
      period_id: expect.any(String),
      total_score: expect.closeTo(3.7, 10),
      average_score: expect.closeTo(3.7, 10),
      scored_count: 1,
      unscored_count: 1,
    });

    expect(overall.map((o) => [o.participantId, o.overall.status])).toEqual([
      ["p1", "scored"],
      ["p2", "missingData"],
    ]);
    expect(participantResults.some((r) => r.participant_id === "p2")).toBe(false);
  });

  it("keeps the overall score of a participant with fewer than 3 peers but leaves it out of the sprint total (AC8)", () => {
    const twoPeers = fullRows.filter((r) => r.rater_key !== "t3");
    const { typeScores, overall, periodResult } = buildPeriodResults(
      input({
        participantIds: ["p1", "p2"],
        scoreRows: [...fullRows, ...twoPeers.map((r) => ({ ...r, participant_id: "p2" }))],
      }),
    );

    // p2'nin genel puanı hesaplanır ve saklanır: öz 5 · akran 3 · mentor 4 → 3,7
    expect(typeScores.find((t) => t.participant_id === "p2" && t.evaluation_type === null)?.score).toBeCloseTo(3.7, 10);
    expect(overall.find((o) => o.participantId === "p2")?.completedPeerCount).toBe(2);
    // Sprint toplamına yalnızca p1 girer; p2 girmeyenlere sayılır.
    expect(periodResult).toMatchObject({ scored_count: 1, unscored_count: 1 });
    expect(periodResult.total_score).toBeCloseTo(3.7, 10);
  });

  it("does not give program_team a type of its own in the overall score", () => {
    const { typeScores } = buildPeriodResults(
      input({ scoreRows: [...fullRows, row({ rater_type: "program_team", rater_key: "x", rater_id: "x", score: 1 })] }),
    );

    expect(typeScores.map((t) => t.evaluation_type)).not.toContain("program_team");
    expect(typeScores.find((t) => t.evaluation_type === null)?.score).toBeCloseTo(3.7, 10);
  });

  it("writes competency rows with a separate row per mentor", () => {
    const { participantResults } = buildPeriodResults(
      input({
        scoreRows: [
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", score: 5 }),
          row({ rater_type: "mentor", rater_key: "m2", rater_id: "m2", score: 3 }),
        ],
      }),
    );
    const mentor = participantResults.filter((r) => r.rater_type === "mentor");

    expect(mentor.map((r) => [r.rater_id, r.avg_score])).toEqual([
      [null, 4],
      ["m1", 5],
      ["m2", 3],
    ]);
  });
});
