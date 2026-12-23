import { describe, expect, it } from "vitest";

import { buildPeriodResults, competencyWeights, type PeriodResultsInput } from "./build-period-results";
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

  describe("competency weights (PO, 23 Aralık 2026)", () => {
    const teammate = (rows: PeriodScoreRow[], competencyWeights?: Map<string, number>) =>
      buildPeriodResults(input({ scoreRows: rows, competencyWeights })).typeScores.find(
        (t) => t.evaluation_type === "teammate",
      )?.score;
    // c1: üç soru, hepsi 5 · c2: bir soru, 1
    const rows = [
      row({ competency_id: "c1", period_question_id: "q1", score: 5 }),
      row({ competency_id: "c1", period_question_id: "q2", score: 5 }),
      row({ competency_id: "c1", period_question_id: "q3", score: 5 }),
      row({ competency_id: "c2", period_question_id: "q4", score: 1 }),
    ];

    it("counts each competency by its weight, not by its number of questions", () => {
      expect(teammate(rows, new Map([["c1", 50], ["c2", 50]]))).toBeCloseTo(3, 10);
      // 5×0,25 + 1×0,75 = 2
      expect(teammate(rows, new Map([["c1", 25], ["c2", 75]]))).toBeCloseTo(2, 10);
    });

    it("keeps the average of all questions when the period has no competency weights", () => {
      expect(teammate(rows)).toBe(4);
      expect(teammate(rows, new Map())).toBe(4);
    });

    it("shares out the weight of a competency without a score in the type", () => {
      // c3 (50) sorulmadı: c1 30 / 40, c2 10 / 40 → 5×0,75 + 1×0,25 = 4
      expect(teammate(rows, new Map([["c1", 30], ["c2", 10], ["c3", 60]]))).toBeCloseTo(4, 10);
    });

    it("counts a competency without a weight row with the average weight", () => {
      // c1 40, c9 60 → ortalama 50; c2'nin satırı yok: (5×40 + 1×50) / 90 = 2,777…
      expect(teammate(rows, new Map([["c1", 40], ["c9", 60]]))).toBeCloseTo(250 / 90, 10);
    });

    it("goes into the overall score", () => {
      const { overall } = buildPeriodResults(
        input({ scoreRows: rows, typeWeights: [{ typeId: "teammate", weight: 100 }], competencyWeights: new Map([["c1", 25], ["c2", 75]]) }),
      );
      expect(overall[0].overall).toEqual({ status: "scored", score: expect.closeTo(2, 10) });
    });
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

  it("counts a participant with 1 or 2 peers in the sprint total (no 3-peer rule, PO 22 Aralık 2026)", () => {
    const twoPeers = fullRows.filter((r) => r.rater_key !== "t3");
    // p3: tek akran (t1 = 4) → öz 5 · akran 4 · mentor 4 → 5×0,2 + 4×0,5 + 4×0,3 = 4,2
    const onePeer = fullRows.filter((r) => r.rater_key !== "t2" && r.rater_key !== "t3");
    const { typeScores, overall, periodResult } = buildPeriodResults(
      input({
        participantIds: ["p1", "p2", "p3"],
        scoreRows: [
          ...fullRows,
          ...twoPeers.map((r) => ({ ...r, participant_id: "p2" })),
          ...onePeer.map((r) => ({ ...r, participant_id: "p3" })),
        ],
      }),
    );

    // p2: öz 5 · akran (4 + 2) / 2 = 3 · mentor 4 → 3,7
    expect(typeScores.find((t) => t.participant_id === "p2" && t.evaluation_type === null)?.score).toBeCloseTo(3.7, 10);
    expect(typeScores.find((t) => t.participant_id === "p3" && t.evaluation_type === null)?.score).toBeCloseTo(4.2, 10);
    expect(overall.find((o) => o.participantId === "p2")?.completedPeerCount).toBe(2);
    expect(overall.find((o) => o.participantId === "p3")?.completedPeerCount).toBe(1);
    // Üçü de sprint toplamına girer: 3,7 + 3,7 + 4,2 = 11,6
    expect(periodResult).toMatchObject({ scored_count: 3, unscored_count: 0 });
    expect(periodResult.total_score).toBeCloseTo(11.6, 10);
  });

  it("keeps the overall score of a participant with no peer form but leaves it out of the sprint total (AC8)", () => {
    // Akranın ağırlığı yoksa genel puan akransız da oluşur; 0 akranlı katılımcı yine toplama girmez.
    const noPeer = fullRows.filter((r) => r.rater_type !== "teammate");
    const { typeScores, overall, periodResult } = buildPeriodResults(
      input({
        participantIds: ["p1", "p2"],
        typeWeights: [
          { typeId: "self", weight: 50 },
          { typeId: "mentor", weight: 50 },
        ],
        scoreRows: [...fullRows, ...noPeer.map((r) => ({ ...r, participant_id: "p2" }))],
      }),
    );

    // p2: öz 5 · mentor 4 → 4,5; saklanır ama sprint toplamına girmez
    expect(typeScores.find((t) => t.participant_id === "p2" && t.evaluation_type === null)?.score).toBeCloseTo(4.5, 10);
    expect(overall.find((o) => o.participantId === "p2")?.completedPeerCount).toBe(0);
    expect(periodResult).toMatchObject({ scored_count: 1, unscored_count: 1 });
    expect(periodResult.total_score).toBeCloseTo(4.5, 10);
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

  it("writes a type-weighted combined competency row (not an equal average)", () => {
    // öz 4 (ağırlık 50) · akran 3 (ağırlık 30) · mentor 5 (ağırlık 20)
    // ağırlıklı: 4×0,5 + 3×0,3 + 5×0,2 = 3,9 (eşit ortalama 4,0 olurdu)
    const { participantResults } = buildPeriodResults(
      input({
        typeWeights: [
          { typeId: "self", weight: 50 },
          { typeId: "teammate", weight: 30 },
          { typeId: "mentor", weight: 20 },
        ],
        scoreRows: [
          row({ rater_type: "self", rater_key: "s", score: 4 }),
          row({ rater_type: "teammate", rater_key: "t1", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t2", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t3", score: 3 }),
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", score: 5 }),
        ],
      }),
    );

    const combined = participantResults.filter((r) => r.rater_type === null);
    expect(combined).toEqual([
      {
        period_id: "per1",
        participant_id: "p1",
        competency_id: "c1",
        rater_type: null,
        rater_id: null,
        avg_score: 3.9,
        rater_count: 5,
        hidden_by_threshold: false,
        level_id: null,
      },
    ]);
  });

  it("writes a combined competency row with null avg_score and null level_id when a weighted type is missing", () => {
    const { participantResults } = buildPeriodResults(
      input({
        levels: [{ id: "lvl-general", label: "Güçlü", minScore: 1, maxScore: 5, raterType: null }],
        scoreRows: [
          row({ rater_type: "self", rater_key: "s", score: 4 }),
          row({ rater_type: "teammate", rater_key: "t1", score: 4 }),
          row({ rater_type: "teammate", rater_key: "t2", score: 4 }),
          row({ rater_type: "teammate", rater_key: "t3", score: 4 }),
        ],
      }),
    );

    const combined = participantResults.find((r) => r.rater_type === null);
    expect(combined).toMatchObject({
      rater_type: null,
      rater_id: null,
      avg_score: null,
      rater_count: 0,
      hidden_by_threshold: false,
      level_id: null,
    });
  });

  it.each([
    ["one", ["t2", "t3"]],
    ["two", ["t3"]],
  ])("never hides the combined competency row or the peer row with %s peer(s)", (_label, dropped) => {
    const rows = fullRows.filter((r) => !dropped.includes(r.rater_key));
    const { participantResults } = buildPeriodResults(input({ scoreRows: rows }));

    const combined = participantResults.find((r) => r.rater_type === null);
    expect(combined).toMatchObject({ rater_type: null, rater_id: null, hidden_by_threshold: false });
    expect(combined?.avg_score).not.toBeNull();

    const peer = participantResults.filter((r) => r.rater_type === "teammate");
    expect(peer).toHaveLength(1);
    expect(peer[0]).toMatchObject({ rater_id: null, rater_count: 3 - dropped.length, hidden_by_threshold: false });
    expect(peer[0].avg_score).not.toBeNull();
    expect(participantResults.every((r) => r.hidden_by_threshold === false)).toBe(true);
  });

  it("picks combined competency level_id from general levels only and handles 33.3/33.3/33.4 boundary drift", () => {
    // 3×(33,3/100) + 3×(33,3/100) + 3×(33,4/100) = 2,9999999999999996 → kaydedilen 3,00 → üst seviye (3–5)
    const { participantResults } = buildPeriodResults(
      input({
        typeWeights: [
          { typeId: "self", weight: 33.3 },
          { typeId: "teammate", weight: 33.3 },
          { typeId: "mentor", weight: 33.4 },
        ],
        levels: [
          { id: "lvl-low", label: "Gelişmeli", minScore: 1, maxScore: 2.99, raterType: null },
          { id: "lvl-high", label: "Güçlü", minScore: 3, maxScore: 5, raterType: null },
          { id: "lvl-self-only", label: "Öz Özel", minScore: 1, maxScore: 5, raterType: "self" },
        ],
        scoreRows: [
          row({ rater_type: "self", rater_key: "s", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t1", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t2", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t3", score: 3 }),
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", score: 3 }),
        ],
      }),
    );

    const combined = participantResults.find((r) => r.rater_type === null);
    expect(combined).toMatchObject({
      avg_score: 3,
      level_id: "lvl-high",
    });
  });

  it("does not round intermediate relation scores before computing the combined competency score", () => {
    // akran ve mentor: üç sorunun puanları 1, 2, 2 → (1+2+2)/3 = 5/3 (1,6666...; yuvarlansa 1,67)
    // 5/3 × 0,5 + 5/3 × 0,3 + 3 × 0,2 = 1,9333... → 1,93 (ara yuvarlama olsaydı 1,67×0,8 + 0,6 = 1,936 → 1,94)
    const { participantResults } = buildPeriodResults(
      input({
        typeWeights: [
          { typeId: "teammate", weight: 50 },
          { typeId: "mentor", weight: 30 },
          { typeId: "self", weight: 20 },
        ],
        scoreRows: [
          row({ rater_type: "self", rater_key: "s", period_question_id: "q1", score: 3 }),
          row({ rater_type: "teammate", rater_key: "t1", period_question_id: "q1", score: 1 }),
          row({ rater_type: "teammate", rater_key: "t2", period_question_id: "q1", score: 2 }),
          row({ rater_type: "teammate", rater_key: "t3", period_question_id: "q1", score: 2 }),
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", period_question_id: "q1", score: 1 }),
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", period_question_id: "q2", score: 2 }),
          row({ rater_type: "mentor", rater_key: "m1", rater_id: "m1", period_question_id: "q3", score: 2 }),
        ],
      }),
    );

    const combined = participantResults.find((r) => r.rater_type === null);
    expect(combined?.avg_score).toBe(1.93);
  });
});

describe("technical and inventory type scores (Efe rev25b)", () => {
  const weights = [
    { typeId: "self", weight: 20 },
    { typeId: "teammate", weight: 30 },
    { typeId: "mentor", weight: 20 },
    { typeId: "technical", weight: 10 },
    { typeId: "baseline_inventory", weight: 20 },
  ];

  it("puts every weighted type into the overall score and keeps the inventory source period", () => {
    // öz 5 · akran 3 · mentor 4 · teknik 4,5 · başlangıç envanteri 2
    // 5×0,2 + 3×0,3 + 4×0,2 + 4,5×0,1 + 2×0,2 = 1 + 0,9 + 0,8 + 0,45 + 0,4 = 3,55
    const { typeScores, overall } = buildPeriodResults(
      input({
        scoreRows: fullRows,
        typeWeights: weights,
        externalTypeScores: [
          { participantId: "p1", type: "technical", score: 4.5, sourcePeriodId: null },
          { participantId: "p1", type: "baseline_inventory", score: 2, sourcePeriodId: "inv1" },
          // Not weighted: ignored, not written.
          { participantId: "p1", type: "end_inventory", score: 3, sourcePeriodId: "inv2" },
        ],
      }),
    );

    expect(overall[0].overall).toEqual({ status: "scored", score: expect.closeTo(3.55, 10) });
    expect(typeScores).toContainEqual({
      period_id: "per1",
      participant_id: "p1",
      evaluation_type: "baseline_inventory",
      score: 2,
      source_period_id: "inv1",
    });
    expect(typeScores).toContainEqual(expect.objectContaining({ evaluation_type: "technical", score: 4.5, source_period_id: null }));
    expect(typeScores.some((t) => t.evaluation_type === "end_inventory")).toBe(false);
  });

  it("keeps the missing-type rule: no technical score → no overall score (no reweighting)", () => {
    const { overall } = buildPeriodResults(
      input({
        scoreRows: fullRows,
        typeWeights: weights,
        externalTypeScores: [{ participantId: "p1", type: "baseline_inventory", score: 2, sourcePeriodId: "inv1" }],
      }),
    );
    expect(overall[0].overall).toEqual({ status: "missingData", missingTypeIds: ["technical"] });
  });

  it("still gives each competency a combined score from self/peer/mentor, rescaled to 100", () => {
    const { participantResults } = buildPeriodResults(
      input({ scoreRows: fullRows, typeWeights: weights, externalTypeScores: [] }),
    );
    const combined = participantResults.find((r) => r.rater_type === null && r.competency_id === "c1");
    // öz 5 ×20/70 + akran 3 ×30/70 + mentor 4 ×20/70 = (100 + 90 + 80) / 70 ≈ 3,857
    expect(combined?.avg_score).toBe(3.86); // stored rounded to 2 decimals
  });
});

describe("competencyWeights (rev25b)", () => {
  it("keeps self/peer/mentor weights as they are when only those are weighted", () => {
    const weights = [
      { typeId: "self", weight: 20 },
      { typeId: "teammate", weight: 80 },
    ];
    expect(competencyWeights(weights)).toEqual(weights);
  });

  it("drops technical/inventory and rescales the rest to 100; nothing left → empty", () => {
    expect(
      competencyWeights([
        { typeId: "self", weight: 25 },
        { typeId: "mentor", weight: 25 },
        { typeId: "technical", weight: 50 },
      ]),
    ).toEqual([
      { typeId: "self", weight: 50 },
      { typeId: "mentor", weight: 50 },
    ]);
    expect(competencyWeights([{ typeId: "technical", weight: 100 }])).toEqual([]);
  });
});
