import { describe, expect, it, vi } from "vitest";

import { loadResults, type LoadResultsDeps } from "./load-results";
import { RESULT_MESSAGES } from "./messages";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const AT = "2026-12-06T10:00:00Z";

function result(overrides: Record<string, unknown>) {
  return {
    participant_id: "p1",
    competency_id: "c1",
    rater_type: "teammate",
    rater_id: null,
    avg_score: 4,
    rater_count: 3,
    computed_at: AT,
    ...overrides,
  };
}

function makeDeps(overrides: Partial<LoadResultsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canReadResults: vi.fn(async () => true),
    canWriteResults: vi.fn(async () => true),
    canApproveResults: vi.fn(async () => true),
    getPeriod: vi.fn(async (): Promise<unknown> => ({
      id: PERIOD_ID,
      title: "Sprint 3",
      status: "closed",
      result_status: "pending",
    })),
    listParticipantResults: vi.fn(async (): Promise<unknown> => [
      result({}),
      result({ rater_type: "self", avg_score: 5, rater_count: 1 }),
      result({ rater_type: "mentor", avg_score: "4.00", rater_count: 2 }),
      result({ rater_type: "mentor", rater_id: "m2", avg_score: 3, rater_count: 1 }),
      result({ rater_type: "mentor", rater_id: "m1", avg_score: 5, rater_count: 1 }),
      result({ rater_type: "program_team", avg_score: null, rater_count: 0 }),
    ]),
    listTypeScores: vi.fn(async (): Promise<unknown> => [
      { participant_id: "p1", evaluation_type: "teammate", score: 4, computed_at: AT },
      { participant_id: "p1", evaluation_type: "mentor", score: 4, computed_at: AT },
      { participant_id: "p1", evaluation_type: null, score: 4, computed_at: AT },
      { participant_id: "p2", evaluation_type: "teammate", score: 3, computed_at: AT },
    ]),
    getPeriodResult: vi.fn(
      async (): Promise<unknown> => ({
        total_score: "4",
        average_score: "4",
        scored_count: 1,
        unscored_count: 1,
        computed_at: AT,
      }),
    ),
    listTypeWeights: vi.fn(async (): Promise<unknown> => [
      { evaluation_type: "teammate", weight: 60 },
      { evaluation_type: "mentor", weight: 40 },
    ]),
    listParticipantIds: vi.fn(async (): Promise<unknown> => [{ ratee_id: "p1" }, { ratee_id: "p2" }, { ratee_id: "p1" }]),
    canReadComments: vi.fn(async () => true),
    listComments: vi.fn(async (): Promise<unknown> => [
      { participant_id: "p1", competency_id: "c1", rater_type: "mentor", texts: ["İkinci"], rater_id: "m2" },
      { participant_id: "p1", competency_id: "c1", rater_type: "teammate", texts: ["Alfa", "Zebra"], rater_id: null },
      { participant_id: "p1", competency_id: "c1", rater_type: "member_to_mentor", texts: ["Gizli"], rater_id: null },
    ]),
    listCompetencies: vi.fn(async (): Promise<unknown> => [{ id: "c1", name: "İletişim" }]),
    listUsers: vi.fn(async (): Promise<unknown> => [
      { id: "p1", name: "Ayşe", surname: "Kaya" },
      { id: "p2", name: "Burak", surname: "Demir" },
      { id: "m1", name: "Cem", surname: "Arslan" },
      { id: "m2", name: "Deniz", surname: "Yıldız" },
    ]),
    logError: vi.fn(),
    ...overrides,
  } satisfies LoadResultsDeps;
}

async function load(overrides: Partial<LoadResultsDeps> = {}) {
  const result = await loadResults(PERIOD_ID, makeDeps(overrides));
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

describe("loadResults", () => {
  it("shows each relation separately and every mentor by name (AC4)", async () => {
    const data = await load();
    const ayse = data.participants.find((p) => p.name === "Ayşe Kaya")!;
    const cells = ayse.competencies[0].relations;

    expect(cells.map((c) => [c.relation, c.score, c.raterCount])).toEqual([
      ["self", 5, 1],
      ["teammate", 4, 3],
      ["mentor", 4, 2],
      ["program_team", null, 0],
    ]);
    expect(cells.find((c) => c.relation === "mentor")?.raters).toEqual([
      { raterId: "m1", name: "Cem Arslan", score: 5 },
      { raterId: "m2", name: "Deniz Yıldız", score: 3 },
    ]);
  });

  it("lists open inventory answers without a competency apart from the competencies", async () => {
    const data = await load({
      listComments: vi.fn(async (): Promise<unknown> => [
        { participant_id: "p1", competency_id: null, rater_type: "self", texts: ["Pratik yapmak"], rater_id: null },
      ]),
    });
    const ayse = data.participants.find((p) => p.id === "p1")!;

    expect(ayse.inventoryTexts).toEqual(["Pratik yapmak"]);
    expect(ayse.competencies.map((c) => c.id)).toEqual(["c1"]);
    expect(data.participants.find((p) => p.id === "p2")?.inventoryTexts).toEqual([]);
  });

  it("groups comments by competency and relation, mentors with their names (AC6)", async () => {
    const data = await load();
    const ayse = data.participants.find((p) => p.id === "p1")!;

    expect(ayse.competencies[0].comments).toEqual([
      { relation: "teammate", raterName: null, kind: "unspecified", texts: ["Alfa", "Zebra"] },
      { relation: "mentor", raterName: "Deniz Yıldız", kind: "unspecified", texts: ["İkinci"] },
    ]);
  });

  it("preserves comment_kind and falls back to competency_name from get_period_comments_v3", async () => {
    const data = await load({
      listCompetencies: vi.fn(async (): Promise<unknown> => [{ id: "c1", name: "İletişim" }]),
      listComments: vi.fn(async (): Promise<unknown> => [
        {
          participant_id: "p1",
          competency_id: "c9",
          competency_name: "Liderlik",
          rater_type: "teammate",
          comment_kind: "strength",
          texts: ["Çok iyi yönlendiriyor"],
          rater_id: null,
        },
        {
          participant_id: "p1",
          competency_id: "c9",
          competency_name: "Liderlik",
          rater_type: "teammate",
          comment_kind: "improvement",
          texts: ["Daha sık özet geçebilir"],
          rater_id: null,
        },
      ]),
    });
    const ayse = data.participants.find((p) => p.id === "p1")!;
    const liderlik = ayse.competencies.find((c) => c.id === "c9")!;

    expect(liderlik.name).toBe("Liderlik");
    expect(liderlik.comments).toEqual([
      { relation: "teammate", raterName: null, kind: "strength", texts: ["Çok iyi yönlendiriyor"] },
      { relation: "teammate", raterName: null, kind: "improvement", texts: ["Daha sık özet geçebilir"] },
    ]);
  });

  it("never exposes rater identities on teammate, self, or member_to_* rows even if rater_id is present (AC1, AC2, AC4)", async () => {
    const deps = makeDeps({
      listParticipantResults: vi.fn(async (): Promise<unknown> => [
        result({ rater_type: "teammate", rater_id: "peer-secret", avg_score: 2, rater_count: 1 }),
        result({ rater_type: "teammate", rater_id: null, avg_score: 4, rater_count: 3 }),
        result({ rater_type: "self", rater_id: "self-secret", avg_score: 1, rater_count: 1 }),
        result({ rater_type: "self", rater_id: null, avg_score: 5, rater_count: 1 }),
        result({ rater_type: "member_to_mentor", rater_id: "member-secret-1", avg_score: 2, rater_count: 1 }),
        result({ rater_type: "member_to_program_team", rater_id: "member-secret-2", avg_score: 3, rater_count: 1 }),
        result({ rater_type: "mentor", rater_id: null, avg_score: 4, rater_count: 1 }),
        result({ rater_type: "mentor", rater_id: "m1", avg_score: 4, rater_count: 1 }),
      ]),
      listComments: vi.fn(async (): Promise<unknown> => [
        { participant_id: "p1", competency_id: "c1", rater_type: "self", texts: ["Öz 1"], rater_id: "self-secret" },
        { participant_id: "p1", competency_id: "c1", rater_type: "self", texts: ["Öz 2"], rater_id: "p1" },
        { participant_id: "p1", competency_id: "c1", rater_type: "teammate", texts: ["Alfa"], rater_id: "peer-secret-1" },
        { participant_id: "p1", competency_id: "c1", rater_type: "teammate", texts: ["Zebra"], rater_id: "peer-secret-2" },
        { participant_id: "p1", competency_id: "c1", rater_type: "member_to_mentor", texts: ["Mentora"], rater_id: "member-secret-1" },
        { participant_id: "p1", competency_id: "c1", rater_type: "member_to_program_team", texts: ["Ekibe"], rater_id: "member-secret-2" },
        { participant_id: "p1", competency_id: "c1", rater_type: "mentor", texts: ["Mentor yorumu"], rater_id: "m1" },
      ]),
    });
    const res = await loadResults(PERIOD_ID, deps);
    if (!res.ok) throw new Error(res.message);

    const ayse = res.data.participants.find((p) => p.id === "p1")!;
    const selfCell = ayse.competencies[0].relations.find((r) => r.relation === "self")!;
    const peerCell = ayse.competencies[0].relations.find((r) => r.relation === "teammate")!;
    const mentorCell = ayse.competencies[0].relations.find((r) => r.relation === "mentor")!;

    expect(selfCell).toEqual({ relation: "self", score: 5, raterCount: 1, raters: [] });
    expect(peerCell).toEqual({ relation: "teammate", score: 4, raterCount: 3, raters: [] });
    expect(mentorCell.raters).toEqual([{ raterId: "m1", name: "Cem Arslan", score: 4 }]);
    expect(ayse.competencies[0].comments).toEqual([
      { relation: "self", raterName: null, kind: "unspecified", texts: ["Öz 1", "Öz 2"] },
      { relation: "teammate", raterName: null, kind: "unspecified", texts: ["Alfa", "Zebra"] },
      { relation: "mentor", raterName: "Cem Arslan", kind: "unspecified", texts: ["Mentor yorumu"] },
    ]);
    expect(deps.listUsers).toHaveBeenCalledWith(["p1", "p2", "m1"]);

    const serialized = JSON.stringify(res.data);
    expect(serialized).not.toContain("peer-secret");
    expect(serialized).not.toContain("self-secret");
    expect(serialized).not.toContain("member-secret");
  });

  it("shows a peer score with 2 raters and an old hidden flag to the program team (no threshold, PO 22 Aralık 2026)", async () => {
    const data = await load({
      listParticipantResults: vi.fn(async (): Promise<unknown> => [
        result({ rater_type: "teammate", avg_score: 4.5, rater_count: 2, hidden_by_threshold: true }),
      ]),
    });

    const ayse = data.participants.find((p) => p.id === "p1")!;
    const peerCell = ayse.competencies[0].relations.find((r) => r.relation === "teammate")!;
    expect(peerCell).toEqual({ relation: "teammate", score: 4.5, raterCount: 2, raters: [] });
  });

  it("shows the overall score, or what is missing instead of zero (AC7, AC8)", async () => {
    const data = await load();
    const [ayse, burak] = [data.participants.find((p) => p.id === "p1")!, data.participants.find((p) => p.id === "p2")!];

    expect(ayse.overall).toEqual({ status: "scored", score: 4 });
    expect(burak.overall).toEqual({ status: "missingData", missingTypeIds: ["mentor"] });
    expect(burak.typeScores).toEqual([
      { typeId: "self", score: null, includedInOverall: false, weight: null },
      { typeId: "teammate", score: 3, includedInOverall: true, weight: 60 },
      { typeId: "mentor", score: null, includedInOverall: true, weight: 40 },
    ]);
  });

  describe("type scores (US 3.1.1, T3.1.1-1)", () => {
    it("lists a type without a weight as not included in the overall score (AC6)", async () => {
      const data = await load({
        listTypeScores: vi.fn(async (): Promise<unknown> => [
          { participant_id: "p1", evaluation_type: "self", score: 5, computed_at: AT },
        ]),
      });
      const ayse = data.participants.find((p) => p.id === "p1")!;

      expect(ayse.typeScores.find((t) => t.typeId === "self")).toEqual({
        typeId: "self",
        score: 5,
        includedInOverall: false,
        weight: null,
      });
    });

    it("also lists weighted types that are not calculated from answers, without a score (AC3, AC6)", async () => {
      const data = await load({
        listTypeWeights: vi.fn(async (): Promise<unknown> => [
          { evaluation_type: "teammate", weight: 50 },
          { evaluation_type: "technical", weight: 50 },
        ]),
      });
      const burak = data.participants.find((p) => p.id === "p2")!;

      expect(burak.typeScores.map((t) => t.typeId)).toEqual(["self", "teammate", "mentor", "technical"]);
      expect(burak.typeScores.find((t) => t.typeId === "technical")).toEqual({
        typeId: "technical",
        score: null,
        includedInOverall: true,
        weight: 50,
      });
    });

    it("keeps the type score unrounded (AC5)", async () => {
      const data = await load({
        listTypeScores: vi.fn(async (): Promise<unknown> => [
          { participant_id: "p1", evaluation_type: "teammate", score: "3.6666666667", computed_at: AT },
        ]),
      });
      const ayse = data.participants.find((p) => p.id === "p1")!;

      expect(ayse.typeScores.find((t) => t.typeId === "teammate")?.score).toBe(3.6666666667);
    });
  });

  describe("self evaluation gap (US 3.1.3, T3.1.3-1)", () => {
    it("compares self with the weighted peer and mentor scores (AC1, AC2)", async () => {
      // öz 5 · akran 4 (%60) · mentor 4 (%40) → karşılaştırma 4, fark +1,0 → Kör nokta
      const data = await load();
      const ayse = data.participants.find((p) => p.id === "p1")!;

      expect(ayse.competencies[0].selfGap).toEqual({ gap: 1, comparisonScore: 4, label: "blindSpot" });
    });

    it("shows the gap to the program team with a single peer (AC3)", async () => {
      const data = await load({
        listParticipantResults: vi.fn(async (): Promise<unknown> => [
          result({ rater_type: "self", avg_score: 2, rater_count: 1 }),
          result({ rater_type: "teammate", avg_score: 4, rater_count: 1 }),
          result({ rater_type: "mentor", avg_score: 3, rater_count: 1 }),
        ]),
      });
      const ayse = data.participants.find((p) => p.id === "p1")!;

      // (4 × 60 + 3 × 40) / 100 = 3,6 → fark −1,6 → Gizli güç
      expect(ayse.competencies[0].selfGap?.gap).toBe(-1.6);
      expect(ayse.competencies[0].selfGap?.label).toBe("hiddenStrength");
    });

    it("has no gap without a self score", async () => {
      const data = await load({
        listParticipantResults: vi.fn(async (): Promise<unknown> => [result({})]),
      });
      const ayse = data.participants.find((p) => p.id === "p1")!;

      expect(ayse.competencies[0].selfGap).toBeNull();
    });
  });

  it("shows the saved sprint total, average and counts (AC8)", async () => {
    const data = await load();

    expect(data.sprint).toEqual({ total: 4, average: 4, scoredCount: 1, unscoredCount: 1 });
  });

  it("keeps an empty total as empty, not zero, when no participant has an overall score", async () => {
    const data = await load({
      getPeriodResult: vi.fn(
        async (): Promise<unknown> => ({
          total_score: null,
          average_score: null,
          scored_count: 0,
          unscored_count: 2,
          computed_at: AT,
        }),
      ),
    });

    expect(data.sprint).toEqual({ total: null, average: null, scoredCount: 0, unscoredCount: 2 });
  });

  it("lists each participant once, sorted by name", async () => {
    const data = await load();

    expect(data.participants.map((p) => p.name)).toEqual(["Ayşe Kaya", "Burak Demir"]);
  });

  it("lets only a writer compute, and only for a closed, unpublished period (approved too, #316)", async () => {
    expect((await load()).canCompute).toBe(true);
    expect((await load({ canWriteResults: vi.fn(async () => false) })).canCompute).toBe(false);

    const active = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: null, status: "active", result_status: "pending" })),
    });
    expect(active).toMatchObject({ canCompute: false, computeBlockedReason: RESULT_MESSAGES.periodNotClosed });

    const published = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: null, status: "closed", result_status: "published" })),
    });
    expect(published).toMatchObject({ canCompute: false, computeBlockedReason: RESULT_MESSAGES.resultsLocked });

    const approved = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: null, status: "closed", result_status: "approved" })),
    });
    expect(approved).toMatchObject({ canCompute: true, computeBlockedReason: null });
  });

  it("lets only a period updater approve, and only a closed, pending period (US 3.1.5 AC1)", async () => {
    expect(await load()).toMatchObject({ canApprove: true, approval: null });
    expect((await load({ canApproveResults: vi.fn(async () => false) })).canApprove).toBe(false);

    const active = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: null, status: "active", result_status: "pending" })),
    });
    expect(active.canApprove).toBe(false);
  });

  it("shows who approved and when, without the approve button (US 3.1.5 AC3)", async () => {
    const approvedPeriod = {
      id: PERIOD_ID,
      title: null,
      status: "closed",
      result_status: "approved",
      approved_by: "a1",
      approved_at: "2026-12-08T09:00:00Z",
    };
    const listUsers = vi.fn<LoadResultsDeps["listUsers"]>(async () => [
      { id: "p1", name: "Ayşe", surname: "Kaya" },
      { id: "a1", name: "Ece", surname: "Tan" },
    ]);
    const deps = makeDeps({ getPeriod: vi.fn(async () => approvedPeriod), listUsers });

    const result = await loadResults(PERIOD_ID, deps);
    if (!result.ok) throw new Error(result.message);

    expect(result.data).toMatchObject({
      canApprove: false,
      // Onaylı ama yayımlanmamış dönem yeniden hesaplanabilir (#316).
      canCompute: true,
      approval: { approvedAt: "2026-12-08T09:00:00Z", approverName: "Ece Tan" },
    });
    expect(listUsers.mock.calls[0]).toEqual([expect.arrayContaining(["a1"])]);
  });

  it("shows only the date when the approver's name is unknown", async () => {
    const data = await load({
      getPeriod: vi.fn(async () => ({
        id: PERIOD_ID,
        title: null,
        status: "closed",
        result_status: "published",
        approved_by: null,
        approved_at: "2026-12-08T09:00:00Z",
      })),
    });

    expect(data.approval).toEqual({ approvedAt: "2026-12-08T09:00:00Z", approverName: null });
  });

  it("returns the last update time after a correction (US 3.1.4 AC4)", async () => {
    const period = { id: PERIOD_ID, title: null, status: "closed", result_status: "approved" };

    const updated = await load({
      getPeriod: vi.fn(async () => ({ ...period, results_updated_at: "2026-12-08T17:00:00Z" })),
    });
    expect(updated.resultsUpdatedAt).toBe("2026-12-08T17:00:00Z");

    const never = await load({ getPeriod: vi.fn(async () => period) });
    expect(never.resultsUpdatedAt).toBeNull();
  });

  it("lets only a period updater publish, and only an approved period (US 3.1.6 AC1)", async () => {
    const approved = { id: PERIOD_ID, title: null, status: "closed", result_status: "approved" };

    expect(await load()).toMatchObject({ canPublish: false, publishedAt: null });
    expect(await load({ getPeriod: vi.fn(async () => approved) })).toMatchObject({
      canPublish: true,
      canApprove: false,
      publishedAt: null,
    });
    expect((await load({ getPeriod: vi.fn(async () => approved), canApproveResults: vi.fn(async () => false) })).canPublish).toBe(
      false,
    );
  });

  it("shows when a published period was published (US 3.1.6 AC3)", async () => {
    const data = await load({
      getPeriod: vi.fn(async () => ({
        id: PERIOD_ID,
        title: null,
        status: "closed",
        result_status: "published",
        approved_by: null,
        approved_at: "2026-12-08T09:00:00Z",
        published_at: "2026-12-08T10:00:00Z",
      })),
    });

    expect(data).toMatchObject({ canPublish: false, canApprove: false, publishedAt: "2026-12-08T10:00:00Z" });
  });

  it("lets only a period updater unpublish, and only a published period (US 3.1.7 AC1)", async () => {
    const published = { id: PERIOD_ID, title: null, status: "closed", result_status: "published" };
    const approved = { ...published, result_status: "approved" };

    expect((await load()).canUnpublish).toBe(false);
    expect((await load({ getPeriod: vi.fn(async () => approved) })).canUnpublish).toBe(false);
    expect(await load({ getPeriod: vi.fn(async () => published) })).toMatchObject({
      canUnpublish: true,
      canPublish: false,
    });
    expect(
      (await load({ getPeriod: vi.fn(async () => published), canApproveResults: vi.fn(async () => false) })).canUnpublish,
    ).toBe(false);
  });

  it("after unpublishing, shows the approval, hides the publish date and offers publishing again (US 3.1.7 AC4)", async () => {
    const data = await load({
      getPeriod: vi.fn(async () => ({
        id: PERIOD_ID,
        title: null,
        status: "closed",
        result_status: "approved",
        approved_by: null,
        approved_at: "2026-12-08T09:00:00Z",
        published_at: null,
      })),
    });

    expect(data).toMatchObject({
      canPublish: true,
      canUnpublish: false,
      publishedAt: null,
      approval: { approvedAt: "2026-12-08T09:00:00Z", approverName: null },
    });
  });

  it("reports when results have not been computed yet", async () => {
    const data = await load({
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => null),
    });

    expect(data.computedAt).toBeNull();
    expect(data.sprint).toBeNull();
  });

  it("checks the session and read permission first", async () => {
    expect(await loadResults(PERIOD_ID, makeDeps({ getUserId: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: RESULT_MESSAGES.notSignedIn,
    });
    const noRead = makeDeps({ canReadResults: vi.fn(async () => false) });
    expect(await loadResults(PERIOD_ID, noRead)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(noRead.getPeriod).not.toHaveBeenCalled();
  });

  it("opens without comments when the role may not read them (get_period_comments would throw)", async () => {
    const deps = makeDeps({ canReadComments: vi.fn(async () => false) });
    const result = await loadResults(PERIOD_ID, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(deps.listComments).not.toHaveBeenCalled();
    for (const participant of result.data.participants) {
      expect(participant.inventoryTexts).toEqual([]);
      for (const competency of participant.competencies) expect(competency.comments).toEqual([]);
    }
    // Scores are still shown.
    expect(result.data.participants.length).toBeGreaterThan(0);
  });

  it("logs a database failure and shows a plain message", async () => {
    const error = new Error("down");
    const deps = makeDeps({ listComments: vi.fn(async () => Promise.reject(error)) });

    expect(await loadResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("marks autoCompute as 'needed' only for closed pending periods with no computed results and write permission", async () => {
    const needed = await load({
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => null),
    });
    expect(needed.autoCompute).toBe("needed");

    const alreadyComputed = await load();
    expect(alreadyComputed.autoCompute).toBeNull();

    const readOnly = await load({
      canWriteResults: vi.fn(async () => false),
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => null),
    });
    expect(readOnly.autoCompute).toBeNull();

    const activePeriod = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: "Sprint 3", status: "active", result_status: "pending" })),
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => null),
    });
    expect(activePeriod.autoCompute).toBeNull();

    const approvedPeriod = await load({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: "Sprint 3", status: "closed", result_status: "approved" })),
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => null),
    });
    expect(approvedPeriod.autoCompute).toBeNull();

    const zeroParticipantComputed = await load({
      listParticipantResults: vi.fn(async () => []),
      listTypeScores: vi.fn(async () => []),
      getPeriodResult: vi.fn(async () => ({
        total_score: null,
        average_score: null,
        scored_count: 0,
        unscored_count: 0,
        computed_at: AT,
      })),
    });
    expect(zeroParticipantComputed.autoCompute).toBeNull();
  });
});
