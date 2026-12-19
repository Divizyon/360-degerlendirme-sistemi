import { describe, expect, it, vi } from "vitest";

import { buildPeriodResults } from "./build-period-results";
import { RESULT_MESSAGES } from "./messages";
import {
  pickParticipantRows,
  recalculatePeriodResults,
  recalculateResults,
  type RecalculateResultsDeps,
} from "./recalculate-results";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const P1 = "5eed3000-0000-4000-8000-000000000001";
const P2 = "5eed3000-0000-4000-8000-000000000002";
const NOW = new Date("2026-12-08T17:00:00Z");

/** p1'in akran puanı düzeltilmiş (2 → 4); p2'ye dokunulmadı. */
function scoreRows() {
  // Her katılımcıya 3 akran: sprint toplamına girmek için gerekli (AC8).
  return ["a", "b", "c"].flatMap((k) => [
    { participant_id: P1, rater_type: "teammate", rater_key: `k1${k}`, competency_id: "c1", period_question_id: "q1", score: "4" },
    { participant_id: P2, rater_type: "teammate", rater_key: `k2${k}`, competency_id: "c1", period_question_id: "q1", score: "3" },
  ]);
}

function makeDeps(overrides: Partial<RecalculateResultsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canWriteResults: vi.fn(async () => true),
    getPeriod: vi.fn(async (): Promise<unknown> => ({ status: "closed", result_status: "approved" })),
    hasComputedResults: vi.fn(async () => true),
    listScores: vi.fn(async (): Promise<unknown> => scoreRows()),
    listQuestionWeights: vi.fn(async (): Promise<unknown> => [{ id: "q1", weight: "1" }]),
    listScoreLevels: vi.fn(async (): Promise<unknown> => [{ id: "lv", label: "Güçlü", min_score: "4", max_score: "5" }]),
    listTypeWeights: vi.fn(async (): Promise<unknown> => [{ evaluation_type: "teammate", weight: "100" }]),
    listParticipantIds: vi.fn(async (): Promise<unknown> => [{ ratee_id: P1 }, { ratee_id: P2 }]),
    replaceParticipantResults: vi.fn<RecalculateResultsDeps["replaceParticipantResults"]>(async () => {}),
    now: () => NOW,
    logError: vi.fn(),
    ...overrides,
  } satisfies RecalculateResultsDeps;
}

describe("recalculateResults", () => {
  it("rewrites only the corrected participant's rows with the new values (AC1, AC3)", async () => {
    const deps = makeDeps();

    const result = await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps);

    expect(result).toEqual({
      ok: true,
      data: { recalculated: true, participantCount: 1, updatedAt: NOW.toISOString() },
    });
    const [periodId, participantIds, rows, updatedAt] = vi.mocked(deps.replaceParticipantResults).mock.calls[0];
    expect(periodId).toBe(PERIOD_ID);
    expect(participantIds).toEqual([P1]);
    expect(updatedAt).toBe(NOW.toISOString());
    // Yeni değer kullanılır; p2'nin satırı yazılmaz, bu yüzden değişmez.
    expect(rows.participantResults.length).toBeGreaterThan(0);
    expect(rows.participantResults.every((r) => r.participant_id === P1)).toBe(true);
    expect(rows.participantResults).toContainEqual(
      expect.objectContaining({ competency_id: "c1", rater_type: "teammate", avg_score: 4 }),
    );
    expect(rows.typeScores).toEqual([
      expect.objectContaining({ participant_id: P1, evaluation_type: "teammate", score: 4 }),
      expect.objectContaining({ participant_id: P1, evaluation_type: null, score: 4 }),
    ]);
  });

  it("updates the sprint summary from every participant's score (AC2)", async () => {
    const deps = makeDeps();

    await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps);

    const rows = vi.mocked(deps.replaceParticipantResults).mock.calls[0][2];
    expect(rows.periodResult).toEqual({
      period_id: PERIOD_ID,
      total_score: 7,
      average_score: 3.5,
      scored_count: 2,
      unscored_count: 0,
    });
  });

  it("removes duplicate participant ids", async () => {
    const deps = makeDeps();

    await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1, P1] }, deps);

    expect(vi.mocked(deps.replaceParticipantResults).mock.calls[0][1]).toEqual([P1]);
  });

  it("works while results are pending or approved", async () => {
    for (const resultStatus of ["pending", "approved"]) {
      const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status: "closed", result_status: resultStatus })) });
      const result = await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps);
      expect(result.ok).toBe(true);
      expect(deps.replaceParticipantResults).toHaveBeenCalledOnce();
    }
  });

  it("does not touch published results", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status: "closed", result_status: "published" })) });

    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.recalculatePublished,
    });
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it.each(["draft", "active"])("does not run while the period is %s", async (status) => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status, result_status: "pending" })) });

    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.periodNotClosed,
    });
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it("does nothing when the results were never computed", async () => {
    const deps = makeDeps({ hasComputedResults: vi.fn(async () => false) });

    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps)).toEqual({
      ok: true,
      data: { recalculated: false },
    });
    expect(deps.listScores).not.toHaveBeenCalled();
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it("checks the session and permission before anything else", async () => {
    const signedOut = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, signedOut)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.notSignedIn,
    });
    expect(signedOut.getPeriod).not.toHaveBeenCalled();

    const noPermission = makeDeps({ canWriteResults: vi.fn(async () => false) });
    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, noPermission)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.forbidden,
    });
    expect(noPermission.getPeriod).not.toHaveBeenCalled();
    expect(noPermission.canWriteResults).toHaveBeenCalledWith(PERIOD_ID);
  });

  it("rejects a bad period id and a missing participant list", async () => {
    expect(await recalculateResults({ periodId: "x", participantIds: [P1] }, makeDeps())).toEqual({
      ok: false,
      message: RESULT_MESSAGES.periodNotFound,
    });
    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [] }, makeDeps())).toEqual({
      ok: false,
      message: RESULT_MESSAGES.noCorrectedParticipants,
    });
    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: ["x"] }, makeDeps())).toEqual({
      ok: false,
      message: RESULT_MESSAGES.noCorrectedParticipants,
    });
    expect(
      await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, makeDeps({ getPeriod: vi.fn(async () => null) })),
    ).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
  });

  it("needs type weights for the overall score", async () => {
    const deps = makeDeps({ listTypeWeights: vi.fn(async () => []) });

    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.noTypeWeights,
    });
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it("hides database errors behind a general message", async () => {
    const deps = makeDeps({
      replaceParticipantResults: vi.fn(async () => {
        throw new Error("db down");
      }),
    });

    expect(await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.recalculateFailed,
    });
    expect(deps.logError).toHaveBeenCalledOnce();
  });
});

describe("pickParticipantRows", () => {
  it("keeps only the given participants and the whole period summary", () => {
    const results = buildPeriodResults({
      periodId: PERIOD_ID,
      participantIds: [P1, P2],
      scoreRows: [
        { participant_id: P1, rater_type: "self", rater_key: "s1", competency_id: "c1", period_question_id: "q1", score: 5 },
        { participant_id: P2, rater_type: "self", rater_key: "s2", competency_id: "c1", period_question_id: "q1", score: 3 },
      ],
      questionWeights: new Map([["q1", 1]]),
      levels: [],
      typeWeights: [{ typeId: "self", weight: 100 }],
    });

    const rows = pickParticipantRows(results, [P2]);

    expect(rows.participantResults.every((r) => r.participant_id === P2)).toBe(true);
    expect(rows.participantResults.length).toBeGreaterThan(0);
    expect(rows.typeScores.every((r) => r.participant_id === P2)).toBe(true);
    expect(rows.periodResult).toBe(results.periodResult);
  });

  describe("team results", () => {
    const P3 = "5eed3000-0000-4000-8000-000000000003";
    const threeParticipants = () =>
      [[P1, "4"], [P2, "3"], [P3, "5"]].flatMap(([participant_id, score]) =>
        ["a", "b", "c"].map((k) => ({
          participant_id,
          rater_type: "teammate",
          rater_key: `${participant_id}${k}`,
          competency_id: "c1",
          period_question_id: "q1",
          score,
        })),
      );

    it("averages over every participant of the period, not only the corrected ones", async () => {
      const deps = makeDeps({
        listScores: vi.fn(async (): Promise<unknown> => threeParticipants()),
        listParticipantIds: vi.fn(async (): Promise<unknown> => [{ ratee_id: P1 }, { ratee_id: P2 }, { ratee_id: P3 }]),
        getPeriod: vi.fn(async (): Promise<unknown> => ({ status: "closed", result_status: "approved", team_id: 7 })),
      });

      await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps);

      const rows = vi.mocked(deps.replaceParticipantResults).mock.calls[0][2];
      // Yalnızca P1 satırları yazılır ama ekip ortalaması (4 + 3 + 5) / 3 = 4, rater_count 3.
      expect(rows.participantResults.every((r) => r.participant_id === P1)).toBe(true);
      expect(rows.teamResults).toEqual([
        { period_id: PERIOD_ID, team_id: 7, competency_id: "c1", avg_score: 4, rater_count: 3, self_avg: null, others_avg: null },
      ]);
    });

    it("pickParticipantRows keeps team rows unfiltered and empty without a team", () => {
      const results = buildPeriodResults({
        periodId: PERIOD_ID,
        participantIds: [P1, P2, P3],
        scoreRows: threeParticipants() as never,
        questionWeights: new Map([["q1", 1]]),
        levels: [],
        typeWeights: [{ typeId: "teammate", weight: 100 }],
      });

      expect(pickParticipantRows(results, [P1], 7).teamResults).toHaveLength(1);
      expect(pickParticipantRows(results, [P1], null).teamResults).toEqual([]);
      expect(pickParticipantRows(results, [P1]).teamResults).toEqual([]);
    });

    it("writes no team row when the period has no team", async () => {
      const deps = makeDeps({
        listScores: vi.fn(async (): Promise<unknown> => threeParticipants()),
        getPeriod: vi.fn(async (): Promise<unknown> => ({ status: "closed", result_status: "approved", team_id: null })),
      });

      await recalculateResults({ periodId: PERIOD_ID, participantIds: [P1] }, deps);

      expect(vi.mocked(deps.replaceParticipantResults).mock.calls[0][2].teamResults).toEqual([]);
    });
  });
});

describe("recalculatePeriodResults (Efe rev25b, after a weight change)", () => {
  it("rewrites every participant of a closed, computed period", async () => {
    const deps = makeDeps();
    expect(await recalculatePeriodResults(PERIOD_ID, deps)).toEqual({
      ok: true,
      data: { recalculated: true, participantCount: 2, updatedAt: NOW.toISOString() },
    });
    expect(vi.mocked(deps.replaceParticipantResults).mock.calls[0][1]).toEqual([P1, P2]);
  });

  it("changes nothing once the results are published", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async (): Promise<unknown> => ({ status: "closed", result_status: "published" })) });
    expect(await recalculatePeriodResults(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.recalculatePublished,
    });
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it.each([
    ["an active period", { status: "active", result_status: "pending" }, true],
    ["a closed period not computed yet", { status: "closed", result_status: "pending" }, false],
  ])("has nothing to rewrite in %s", async (_label, period, computed) => {
    const deps = makeDeps({
      getPeriod: vi.fn(async (): Promise<unknown> => period),
      hasComputedResults: vi.fn(async () => computed),
    });
    expect(await recalculatePeriodResults(PERIOD_ID, deps)).toEqual({ ok: true, data: { recalculated: false } });
    expect(deps.replaceParticipantResults).not.toHaveBeenCalled();
  });

  it("checks session and permission first", async () => {
    const deps = makeDeps({ canWriteResults: vi.fn(async () => false) });
    expect(await recalculatePeriodResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("reads technical scores only when the technical type has a weight", async () => {
    const listTechnicalScores = vi.fn(async (): Promise<unknown> => [{ participant_id: P1, technical_score: 5 }]);
    await recalculatePeriodResults(PERIOD_ID, makeDeps({ listTechnicalScores }));
    expect(listTechnicalScores).not.toHaveBeenCalled();

    const deps = makeDeps({
      listTechnicalScores,
      listTypeWeights: vi.fn(async (): Promise<unknown> => [
        { evaluation_type: "teammate", weight: "50" },
        { evaluation_type: "technical", weight: "50" },
      ]),
    });
    await recalculatePeriodResults(PERIOD_ID, deps);
    expect(listTechnicalScores).toHaveBeenCalledWith(PERIOD_ID);
    const rows = vi.mocked(deps.replaceParticipantResults).mock.calls[0][2];
    // P1: akran 4 ×0,5 + teknik 5 ×0,5 = 4,5. P2 has no technical score → no overall row.
    expect(rows.typeScores).toContainEqual(expect.objectContaining({ participant_id: P1, evaluation_type: null, score: 4.5 }));
    expect(rows.typeScores.some((t) => t.participant_id === P2 && t.evaluation_type === null)).toBe(false);
  });

  it("reads inventory scores of the period's iteration when an inventory type has a weight", async () => {
    const listInventoryScores = vi.fn(async (): Promise<unknown> => [
      { participant_id: P1, period_id: "inv-a", score: 2, iteration_id: 3, ends_at: "2026-09-01" },
      { participant_id: P1, period_id: "inv-b", score: 5, iteration_id: 4, ends_at: "2026-10-01" },
    ]);
    const deps = makeDeps({
      listInventoryScores,
      getIterationId: vi.fn(async () => 3),
      listTypeWeights: vi.fn(async (): Promise<unknown> => [
        { evaluation_type: "teammate", weight: "50" },
        { evaluation_type: "baseline_inventory", weight: "50" },
      ]),
    });
    await recalculatePeriodResults(PERIOD_ID, deps);
    expect(listInventoryScores).toHaveBeenCalledWith("baseline_inventory");
    const rows = vi.mocked(deps.replaceParticipantResults).mock.calls[0][2];
    expect(rows.typeScores).toContainEqual(
      expect.objectContaining({ participant_id: P1, evaluation_type: "baseline_inventory", score: 2, source_period_id: "inv-a" }),
    );
  });
});
