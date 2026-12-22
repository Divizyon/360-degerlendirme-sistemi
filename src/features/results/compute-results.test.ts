import { describe, expect, it, vi } from "vitest";

import { computeResults, type ComputeResultsDeps, recomputeAfterWeightChange } from "./compute-results";
import { RESULT_MESSAGES } from "./messages";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";

function makeDeps(overrides: Partial<ComputeResultsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canWriteResults: vi.fn(async () => true),
    getPeriod: vi.fn(async (): Promise<unknown> => ({ status: "closed", result_status: "pending" })),
    // 3 akran: sprint toplamına girmek için en az 1 akran tamamlamalı (AC8; 3 şartı 22 Aralık'ta kalktı).
    listScores: vi.fn(async (): Promise<unknown> =>
      ["k1", "k2", "k3"].map((rater_key) => ({
        participant_id: "p1",
        rater_type: "teammate",
        rater_key,
        competency_id: "c1",
        period_question_id: "q1",
        score: "4",
        ratee_team_id: 7,
      })),
    ),
    listQuestionWeights: vi.fn(async (): Promise<unknown> => [{ id: "q1", weight: "2" }]),
    listScoreLevels: vi.fn(async (): Promise<unknown> => [
      { id: "lv", label: "Güçlü", min_score: "4", max_score: "5" },
    ]),
    listTypeWeights: vi.fn(async (): Promise<unknown> => [{ evaluation_type: "teammate", weight: "100" }]),
    listParticipantIds: vi.fn(async (): Promise<unknown> => [{ ratee_id: "p1" }, { ratee_id: "p2" }]),
    startComputation: vi.fn(async () => true),
    finishComputation: vi.fn(async () => {}),
    hasComputedResults: vi.fn(async () => false),
    replaceResults: vi.fn(async () => {}),
    logError: vi.fn(),
    ...overrides,
  } satisfies ComputeResultsDeps;
}

describe("computeResults", () => {
  it("computes and saves the period's results", async () => {
    const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});

    const result = await computeResults(PERIOD_ID, makeDeps({ replaceResults }));

    expect(result).toEqual({ ok: true, data: { participantCount: 2, scoredCount: 1 } });
    const [periodId, rows] = replaceResults.mock.calls[0];
    expect(periodId).toBe(PERIOD_ID);
    expect(rows.participantResults).toContainEqual(
      expect.objectContaining({ participant_id: "p1", rater_type: "teammate", avg_score: 4, level_id: "lv" }),
    );
    expect(rows.typeScores).toEqual([
      expect.objectContaining({ participant_id: "p1", evaluation_type: "teammate", score: 4 }),
      expect.objectContaining({ participant_id: "p1", evaluation_type: null, score: 4 }),
    ]);
    expect(rows.periodResult).toEqual({
      period_id: PERIOD_ID,
      total_score: 4,
      average_score: 4,
      scored_count: 1,
      unscored_count: 1,
    });
  });

  it("counts inventory answers without a competency in the type score, without a competency row", async () => {
    const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
    const answer = (question: string, score: string) => ({
      participant_id: "p1",
      rater_type: "self",
      rater_key: "k1",
      competency_id: null,
      period_question_id: question,
      score,
    });
    const deps = makeDeps({
      replaceResults,
      // Eşit aralıklı seçenek puanı tam sayı olmayabilir.
      listScores: vi.fn(async (): Promise<unknown> => [answer("q1", "2.33"), answer("q2", "3.67")]),
      listQuestionWeights: vi.fn(async (): Promise<unknown> => []),
      listTypeWeights: vi.fn(async (): Promise<unknown> => [{ evaluation_type: "self", weight: 100 }]),
    });

    expect(await computeResults(PERIOD_ID, deps)).toMatchObject({ ok: true });
    const [, rows] = replaceResults.mock.calls[0];
    expect(rows.participantResults).toEqual([]);
    expect(rows.teamResults).toEqual([]);
    expect(rows.typeScores).toEqual([
      expect.objectContaining({ evaluation_type: "self", score: expect.closeTo(3) }),
      expect.objectContaining({ evaluation_type: null, score: expect.closeTo(3) }),
    ]);
  });

  it("maps type-specific score_levels by rater_type when computing results", async () => {
    const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
    const deps = makeDeps({
      replaceResults,
      listScoreLevels: vi.fn(async (): Promise<unknown> => [
        { id: "gen-mid", label: "Genel Orta", min_score: "3", max_score: "4.5", rater_type: null },
        { id: "peer-top", label: "Akran Zirve", min_score: "3.8", max_score: "5", rater_type: "teammate" },
      ]),
    });

    const result = await computeResults(PERIOD_ID, deps);

    expect(result.ok).toBe(true);
    const [, rows] = replaceResults.mock.calls[0];
    expect(rows.participantResults).toContainEqual(
      expect.objectContaining({ participant_id: "p1", rater_type: "teammate", level_id: "peer-top" }),
    );
  });

  it("checks the session and permission before anything else", async () => {
    const signedOut = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await computeResults(PERIOD_ID, signedOut)).toEqual({ ok: false, message: RESULT_MESSAGES.notSignedIn });
    expect(signedOut.getPeriod).not.toHaveBeenCalled();

    const noPermission = makeDeps({ canWriteResults: vi.fn(async () => false) });
    expect(await computeResults(PERIOD_ID, noPermission)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(noPermission.getPeriod).not.toHaveBeenCalled();
  });

  it("rejects an id that is not a uuid and a period that does not exist", async () => {
    expect(await computeResults("x", makeDeps())).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(await computeResults(PERIOD_ID, makeDeps({ getPeriod: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: RESULT_MESSAGES.periodNotFound,
    });
  });

  it.each(["draft", "active"])("does not compute while the period is %s", async (status) => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status, result_status: "pending" })) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotClosed });
    expect(deps.replaceResults).not.toHaveBeenCalled();
  });

  it("does not recompute published results", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status: "closed", result_status: "published" })) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.resultsLocked });
    expect(deps.replaceResults).not.toHaveBeenCalled();
  });

  it("asks for type weights when the period has none", async () => {
    const deps = makeDeps({ listTypeWeights: vi.fn(async () => []) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.noTypeWeights });
    expect(deps.replaceResults).not.toHaveBeenCalled();
  });

  it("logs a database failure and shows a plain message", async () => {
    const error = new Error("insert failed");
    const deps = makeDeps({ replaceResults: vi.fn(async () => Promise.reject(error)) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.computeFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
    expect(deps.finishComputation).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);
  });

  it("does not write when the computation lock is already held", async () => {
    const deps = makeDeps({ startComputation: vi.fn(async () => false) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.computeInProgress,
    });
    expect(deps.replaceResults).not.toHaveBeenCalled();
    expect(deps.finishComputation).not.toHaveBeenCalled();
  });

  it("releases the lock even when type weights are missing", async () => {
    const deps = makeDeps({ listTypeWeights: vi.fn(async () => []) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.noTypeWeights });
    expect(deps.finishComputation).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);
  });

  it("skips locking and computing when onlyIfNotComputed is true and results already exist", async () => {
    const deps = makeDeps({ hasComputedResults: vi.fn(async () => true) });

    expect(await computeResults(PERIOD_ID, deps, { onlyIfNotComputed: true })).toEqual({
      ok: true,
      data: { participantCount: 0, scoredCount: 0, skipped: true },
    });
    expect(deps.startComputation).not.toHaveBeenCalled();
    expect(deps.replaceResults).not.toHaveBeenCalled();
    expect(deps.finishComputation).not.toHaveBeenCalled();
  });

  it("never reaches the computation lock when the user has no permission", async () => {
    const deps = makeDeps({ canWriteResults: vi.fn(async () => false) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(deps.startComputation).not.toHaveBeenCalled();
  });

  it("keeps the computed result and logs when finishComputation fails", async () => {
    const finishError = new Error("unlock failed");
    const deps = makeDeps({ finishComputation: vi.fn(async () => Promise.reject(finishError)) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({
      ok: true,
      data: { participantCount: 2, scoredCount: 1 },
    });
    expect(deps.logError).toHaveBeenCalledWith(finishError);
  });

  it("skips writing and releases the lock if another session finished just before startComputation", async () => {
    const hasComputedResults = vi
      .fn<NonNullable<ComputeResultsDeps["hasComputedResults"]>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const deps = makeDeps({ hasComputedResults });

    expect(await computeResults(PERIOD_ID, deps, { onlyIfNotComputed: true })).toEqual({
      ok: true,
      data: { participantCount: 0, scoredCount: 0, skipped: true },
    });
    expect(deps.startComputation).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);
    expect(deps.replaceResults).not.toHaveBeenCalled();
    expect(deps.finishComputation).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);
  });

  it("releases the lock when reading scores fails", async () => {
    const readError = new Error("rpc failed");
    const deps = makeDeps({ listScores: vi.fn(async () => Promise.reject(readError)) });

    expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.computeFailed });
    expect(deps.logError).toHaveBeenCalledWith(readError);
    expect(deps.finishComputation).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);
  });

  describe("team results", () => {
    /** Üç katılımcı, her birine 3 akran: ortalama (4 + 3 + 5) / 3 = 4. */
    const threeParticipants = vi.fn(async (): Promise<unknown> =>
      [["p1", "4"], ["p2", "3"], ["p3", "5"]].flatMap(([participant_id, score]) =>
        ["k1", "k2", "k3"].map((rater_key) => ({
          participant_id,
          rater_type: "teammate",
          rater_key: `${participant_id}${rater_key}`,
          competency_id: "c1",
          period_question_id: "q1",
          score,
        })),
      ),
    );

    it("passes the period's team average to the writer", async () => {
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        listScores: threeParticipants,
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: 7 })),
      });

      await computeResults(PERIOD_ID, deps);

      expect(replaceResults.mock.calls[0][1].teamResults).toEqual([
        { period_id: PERIOD_ID, team_id: 7, competency_id: "c1", avg_score: 4, rater_count: 3, self_avg: null, others_avg: null },
      ]);
    });

    it("still calls the writer with no team rows when the period has no team (old rows are cleared)", async () => {
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        listScores: threeParticipants,
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: null })),
      });

      await computeResults(PERIOD_ID, deps);

      expect(replaceResults.mock.calls[0][1].teamResults).toEqual([]);
    });

    // Veritabanı kısıtı team_results.rater_count >= 3: 3'ten az katılımcılı yetkinliğe ekip satırı yazılmaz.
    it("writes no team row when only one participant has a score", async () => {
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        // Varsayılan fixture: yalnızca p1'in puanı var (p2 boş, sıfır sayılmaz).
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: 7 })),
      });

      expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: true, data: { participantCount: 2, scoredCount: 1 } });

      // Katılımcının kendi sonucu yine yazılır; yalnız ekip satırı yoktur.
      const rows = replaceResults.mock.calls[0][1];
      expect(rows.participantResults).toContainEqual(expect.objectContaining({ participant_id: "p1", avg_score: 4 }));
      expect(rows.teamResults).toEqual([]);
    });

    it("writes no team row with two scored participants", async () => {
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        listScores: vi.fn(async (): Promise<unknown> =>
          [["p1", "4"], ["p2", "5"]].map(([participant_id, score]) => ({
            participant_id,
            rater_type: "teammate",
            rater_key: `${participant_id}k1`,
            competency_id: "c1",
            period_question_id: "q1",
            score,
          })),
        ),
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: 7 })),
      });

      expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: true, data: { participantCount: 2, scoredCount: 2 } });
      expect(replaceResults.mock.calls[0][1].teamResults).toEqual([]);
    });

    it("writes the team row for three participants with a single peer form each", async () => {
      // Katılımcı başına akran sayısı değil, ortalamaya giren katılımcı sayısı önemlidir.
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        listScores: vi.fn(async (): Promise<unknown> =>
          [["p1", "4"], ["p2", "3"], ["p3", "5"]].map(([participant_id, score]) => ({
            participant_id,
            rater_type: "teammate",
            rater_key: `${participant_id}k1`,
            competency_id: "c1",
            period_question_id: "q1",
            score,
          })),
        ),
        listParticipantIds: vi.fn(async (): Promise<unknown> => [{ ratee_id: "p1" }, { ratee_id: "p2" }, { ratee_id: "p3" }]),
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: 7 })),
      });

      await computeResults(PERIOD_ID, deps);

      const rows = replaceResults.mock.calls[0][1];
      expect(rows.participantResults.every((r) => r.hidden_by_threshold === false)).toBe(true);
      expect(rows.teamResults).toEqual([
        { period_id: PERIOD_ID, team_id: 7, competency_id: "c1", avg_score: 4, rater_count: 3, self_avg: null, others_avg: null },
      ]);
    });

    it("counts a participant with a single peer form in the sprint total, without a team row", async () => {
      const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
      const deps = makeDeps({
        replaceResults,
        listScores: vi.fn(async (): Promise<unknown> => [
          { participant_id: "p1", rater_type: "teammate", rater_key: "k1", competency_id: "c1", period_question_id: "q1", score: "3" },
        ]),
        getPeriod: vi.fn(async () => ({ status: "closed", result_status: "pending", team_id: 7 })),
      });

      expect(await computeResults(PERIOD_ID, deps)).toEqual({ ok: true, data: { participantCount: 2, scoredCount: 1 } });
      const rows = replaceResults.mock.calls[0][1];
      expect(rows.periodResult).toMatchObject({ total_score: 3, average_score: 3, scored_count: 1, unscored_count: 1 });
      expect(rows.participantResults.every((r) => r.hidden_by_threshold === false)).toBe(true);
      expect(rows.participantResults).toContainEqual(
        expect.objectContaining({ participant_id: "p1", rater_type: "teammate", rater_id: null, avg_score: 3, rater_count: 1 }),
      );
      // Tek katılımcı: ekip satırı yazılmaz (team_results.rater_count >= 3).
      expect(rows.teamResults).toEqual([]);
    });
  });
});

describe("approved period and weight changes (Efe rev25b, karar #93)", () => {
  it("recomputes approved results; computeResults never touches result_status", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status: "closed", result_status: "approved" })) });
    expect((await computeResults(PERIOD_ID, deps)).ok).toBe(true);
    expect(deps.replaceResults).toHaveBeenCalledTimes(1);
  });

  it("after a weight change recomputes only already computed results", async () => {
    const computed = makeDeps({ hasComputedResults: vi.fn(async () => true) });
    expect(await recomputeAfterWeightChange(PERIOD_ID, computed)).toEqual({ ok: true, data: { recalculated: true } });
    expect(computed.replaceResults).toHaveBeenCalledTimes(1);

    const notYet = makeDeps({ hasComputedResults: vi.fn(async () => false) });
    expect(await recomputeAfterWeightChange(PERIOD_ID, notYet)).toEqual({ ok: true, data: { recalculated: false } });
    expect(notYet.startComputation).not.toHaveBeenCalled();
  });

  it("has nothing to update in a draft or active period", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async () => ({ status: "active", result_status: "pending" })) });
    expect(await recomputeAfterWeightChange(PERIOD_ID, deps)).toEqual({ ok: true, data: { recalculated: false } });
    expect(deps.replaceResults).not.toHaveBeenCalled();
  });

  it("refuses published results", async () => {
    const deps = makeDeps({
      hasComputedResults: vi.fn(async () => true),
      getPeriod: vi.fn(async () => ({ status: "closed", result_status: "published" })),
    });
    expect(await recomputeAfterWeightChange(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.resultsLocked });
    expect(deps.replaceResults).not.toHaveBeenCalled();
  });
});

describe("technical and inventory type scores (karar #94, #95)", () => {
  const weights = vi.fn(async (): Promise<unknown> => [
    { evaluation_type: "teammate", weight: "50" },
    { evaluation_type: "technical", weight: "25" },
    { evaluation_type: "baseline_inventory", weight: "25" },
  ]);

  it("reads the technical score and the chosen inventory period's section scores", async () => {
    const listInventorySectionScores = vi.fn(async (): Promise<unknown> => [
      { participant_id: "p1", baseline_period_id: "inv-b", end_period_id: null, baseline_score: "3", end_score: null },
      { participant_id: "p1", baseline_period_id: "inv-b", end_period_id: null, baseline_score: "5", end_score: null },
    ]);
    const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
    await computeResults(
      PERIOD_ID,
      makeDeps({
        listTypeWeights: weights,
        listTechnicalScores: vi.fn(async (): Promise<unknown> => [{ participant_id: "p1", technical_score: "5" }]),
        listInventorySources: vi.fn(async (): Promise<unknown> => [
          { evaluation_type: "baseline_inventory", source_period_id: "inv-b" },
        ]),
        listInventorySectionScores,
        replaceResults,
      }),
    );
    expect(listInventorySectionScores).toHaveBeenCalledWith("inv-b");
    const { typeScores } = replaceResults.mock.calls[0][1];
    // akran 4 ×0,5 + teknik 5 ×0,25 + başlangıç envanteri (3 + 5) / 2 = 4 ×0,25 = 4,25
    expect(typeScores).toContainEqual(expect.objectContaining({ participant_id: "p1", evaluation_type: null, score: 4.25 }));
    expect(typeScores).toContainEqual(
      expect.objectContaining({ participant_id: "p1", evaluation_type: "baseline_inventory", score: 4, source_period_id: "inv-b" }),
    );
  });

  it("gives no overall score when no inventory period is chosen (no reweighting)", async () => {
    const listInventorySectionScores = vi.fn(async (): Promise<unknown> => []);
    const replaceResults = vi.fn<ComputeResultsDeps["replaceResults"]>(async () => {});
    await computeResults(
      PERIOD_ID,
      makeDeps({
        listTypeWeights: weights,
        listTechnicalScores: vi.fn(async (): Promise<unknown> => [{ participant_id: "p1", technical_score: 5 }]),
        listInventorySources: vi.fn(async (): Promise<unknown> => [
          { evaluation_type: "baseline_inventory", source_period_id: null },
        ]),
        listInventorySectionScores,
        replaceResults,
      }),
    );
    expect(listInventorySectionScores).not.toHaveBeenCalled();
    expect(replaceResults.mock.calls[0][1].typeScores.some((t) => t.evaluation_type === null)).toBe(false);
  });

  it("does not read technical or inventory sources when those types have no weight", async () => {
    const listTechnicalScores = vi.fn(async (): Promise<unknown> => []);
    const listInventorySources = vi.fn(async (): Promise<unknown> => []);
    await computeResults(PERIOD_ID, makeDeps({ listTechnicalScores, listInventorySources }));
    expect(listTechnicalScores).not.toHaveBeenCalled();
    expect(listInventorySources).not.toHaveBeenCalled();
  });
});
