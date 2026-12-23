import { describe, expect, it, vi } from "vitest";

import {
  loadMentorResults,
  MENTOR_RESULTS_MESSAGES,
  parseMentorPeriodParam,
  sortMentorPeriods,
  type LoadMentorResultsDeps,
} from "./load-mentor-results";

const P_NEW = "00000000-0000-4000-8000-000000000002";
const P_OLD = "00000000-0000-4000-8000-000000000001";

function deps(overrides: Partial<LoadMentorResultsDeps> = {}): LoadMentorResultsDeps {
  const scores: Record<string, unknown> = {
    [P_NEW]: [
      { competency_id: null, avg_score: 3.84 },
      { competency_id: "c1", avg_score: 3.9 },
      { competency_id: "c2", avg_score: 3.6 },
    ],
    [P_OLD]: [
      { competency_id: null, avg_score: 3.56 },
      { competency_id: "c1", avg_score: 4.1 },
    ],
  };
  return {
    authorize: async () => ({ ok: true }),
    listFeedbackPeriods: async () => [
      { period_id: P_OLD, rater_type: "member_to_mentor" },
      { period_id: P_NEW, rater_type: "member_to_mentor" },
      { period_id: "other", rater_type: "member_to_program_team" },
    ],
    listPeriodMeta: async () => [
      { id: P_OLD, title: "Seed Sprint 1", published_at: "2026-11-01T00:00:00Z" },
      { id: P_NEW, title: "Seed Sprint 2", published_at: "2026-12-01T00:00:00Z" },
    ],
    getScores: async (id) => scores[id] ?? [],
    listCompetencies: async () => [
      { id: "c1", name: "İletişim" },
      { id: "c2", name: "Geri bildirim" },
    ],
    ...overrides,
  };
}

describe("loadMentorResults", () => {
  it("shows the newest member → mentor period with deltas to the previous one", async () => {
    const result = await loadMentorResults(null, deps());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.periods.map((p) => p.label)).toEqual(["Seed Sprint 2", "Seed Sprint 1"]);
    expect(result.data.selectedPeriod?.id).toBe(P_NEW);
    expect(result.data.overallScore).toBe(3.84);
    expect(result.data.overallDelta).toBe(0.2);
    expect(result.data.competencies).toEqual([
      { competencyId: "c2", name: "Geri bildirim", score: 3.6, delta: null },
      { competencyId: "c1", name: "İletişim", score: 3.9, delta: -0.2 },
    ]);
  });

  it("gives every period oldest first, ordered by its end and not by publication", async () => {
    const getEvaluatorCount = vi.fn(async (id: string) => (id === P_NEW ? 5 : 4));
    const result = await loadMentorResults(
      null,
      deps({
        getEvaluatorCount,
        listPeriodMeta: async () => [
          { id: P_OLD, title: "Sprint 1", ends_at: "2026-11-10T00:00:00Z", published_at: "2026-12-23T10:00:00Z" },
          { id: P_NEW, title: "Sprint 2", ends_at: "2026-12-10T00:00:00Z", published_at: "2026-12-23T09:00:00Z" },
        ],
      }),
    );
    if (!result.ok) throw new Error(result.message);
    expect(result.data.journey.points.map((p) => [p.label, p.overall, p.evaluatorCount])).toEqual([
      ["Sprint 1", 3.56, 4],
      ["Sprint 2", 3.84, 5],
    ]);
    expect(result.data.journey.competencies.map((c) => c.name)).toEqual(["Geri bildirim", "İletişim"]);
  });

  it("shows one team and iteration, reads only its periods and compares with the same team", async () => {
    const getScores = vi.fn(async (id: string) => [{ competency_id: null, avg_score: { a2: 4, a1: 3.5, b2: 2, a0: 3 }[id] ?? null }]);
    const row = (id: string, team_id: number, iteration_id: number, day: string) => ({
      id, team_id, iteration_id, title: `Ekip ${team_id} · Sprint ${id}`, ends_at: `2026-${day}T00:00:00Z`, published_at: null,
    });
    const listIterations = vi.fn(async () => [{ id: 2, name: "2026 Güz Dönemi" }, { id: 1, name: "2026 Bahar Dönemi" }]);
    const own = deps({
      getScores,
      listIterations,
      listFeedbackPeriods: async () => ["a2", "b2", "a1", "a0"].map((period_id) => ({ period_id, rater_type: "member_to_mentor" })),
      listPeriodMeta: async () => [row("a2", 1, 2, "12-20"), row("b2", 2, 2, "12-19"), row("a1", 1, 2, "11-20"), row("a0", 1, 1, "04-20")],
    });
    const result = await loadMentorResults(null, own);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.journey.points.map((p) => p.periodId)).toEqual(["a1", "a2"]);
    expect(result.data.overallDelta).toBe(0.5);
    expect(result.data.scope?.iterations.map((i) => i.label)).toEqual(["2026 Güz Dönemi", "2026 Bahar Dönemi"]);
    expect(getScores).not.toHaveBeenCalledWith("b2");
    // The first period of the iteration compares with the team's last one before it.
    const first = await loadMentorResults("a1", own);
    expect(first.ok && first.data.overallDelta).toBe(0.5);
    // Names are a nicety: the page works without them.
    const nameless = await loadMentorResults(null, { ...own, listIterations: async () => Promise.reject(new Error("x")) });
    expect(nameless.ok && nameless.data.scope?.iterations[0]?.label).toBe("İterasyon 2");
  });

  it("has no delta for the oldest period", async () => {
    const result = await loadMentorResults(P_OLD, deps());
    expect(result.ok && result.data.overallDelta).toBeNull();
  });

  it("loads the distinct evaluator count from get_my_mentor_evaluator_count", async () => {
    const getEvaluatorCount = vi.fn(async () => 4);
    const result = await loadMentorResults(null, deps({ getEvaluatorCount }));
    expect(getEvaluatorCount).toHaveBeenCalledWith(P_NEW);
    expect(result.ok && result.data.evaluatorCount).toBe(4);
  });

  it("returns an empty view when the mentor has no published period", async () => {
    const result = await loadMentorResults(null, deps({ listFeedbackPeriods: async () => [] }));
    expect(result).toEqual({
      ok: true,
      data: { periods: [], selectedPeriod: null, overallScore: null, overallDelta: null, competencies: [], scope: null, journey: { points: [], competencies: [] } },
    });
  });

  it("refuses a period that is not the mentor's", async () => {
    const result = await loadMentorResults("other", deps());
    expect(result).toEqual({ ok: false, message: MENTOR_RESULTS_MESSAGES.periodNotFound });
  });

  it("stops at the role check", async () => {
    const listFeedbackPeriods = vi.fn();
    const result = await loadMentorResults(null, deps({ authorize: async () => ({ ok: false, message: "Yetki yok" }), listFeedbackPeriods }));
    expect(result).toEqual({ ok: false, message: "Yetki yok" });
    expect(listFeedbackPeriods).not.toHaveBeenCalled();
  });

  it("hides database errors behind a plain message", async () => {
    const logError = vi.fn();
    const result = await loadMentorResults(
      null,
      deps({ getScores: async () => Promise.reject(new Error("db")), logError }),
    );
    expect(result).toEqual({ ok: false, message: MENTOR_RESULTS_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("sorts periods newest first and names untitled ones", () => {
    expect(
      sortMentorPeriods(["a", "b"], [
        { id: "a", title: null, published_at: "2026-01-01T00:00:00Z" },
        { id: "b", title: "B", published_at: "2026-02-01T00:00:00Z" },
      ]),
    ).toEqual([
      { id: "b", label: "B" },
      { id: "a", label: "Değerlendirme dönemi" },
    ]);
  });

  it("reads the period param", () => {
    expect(parseMentorPeriodParam(undefined)).toBeNull();
    expect(parseMentorPeriodParam(" x ")).toBe("x");
    expect(parseMentorPeriodParam(["y", "z"])).toBe("y");
  });
});
