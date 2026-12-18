import { describe, expect, it, vi } from "vitest";

import {
  keepLatestPeriodPerTeam,
  loadTeamResults,
  type LoadTeamResultsDeps,
  parseSprintParam,
  TEAM_RESULTS_MESSAGES,
} from "./load-team-results";

function makeDeps(overrides: Partial<LoadTeamResultsDeps> = {}): LoadTeamResultsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    listPublishedPeriods: vi.fn(async (): Promise<unknown> => [
      { id: "p-old-a", published_at: null, source: "system", sprint_id: 1, team_id: 10, result_status: "published" },
      { id: "p-new-a", published_at: null, source: "system", sprint_id: 2, team_id: 10, result_status: "published" },
      { id: "p-new-b", published_at: null, source: "system", sprint_id: 2, team_id: 20, result_status: "published" },
      { id: "p-approved", published_at: null, source: "system", sprint_id: 3, team_id: 10, result_status: "approved" },
      { id: "p-import", published_at: null, source: "system", sprint_id: null, team_id: null, result_status: "published" },
    ]),
    listSprints: vi.fn(async (): Promise<unknown> => [
      { id: 1, name: "Sprint 1", starts_on: "2026-11-02" },
      { id: 2, name: "Sprint 2", starts_on: "2026-11-16" },
    ]),
    listTeams: vi.fn(async (): Promise<unknown> => [
      { id: 10, name: "Squad Alfa" },
      { id: 20, name: "Squad Beta" },
    ]),
    listPeriodResults: vi.fn(async (): Promise<unknown> => [
      { period_id: "p-new-a", average_score: "3.80" },
      { period_id: "p-new-b", average_score: null },
    ]),
    listParticipantResults: vi.fn(async (): Promise<unknown> => [
      {
        period_id: "p-new-a",
        participant_id: "u1",
        competency_id: "c1",
        rater_type: "self",
        rater_id: null,
        avg_score: "4.00",
        rater_count: 1,
        hidden_by_threshold: false,
      },
    ]),
    listCompetencies: vi.fn(async (): Promise<unknown> => [{ id: "c1", name: "İletişim" }]),
    listSprintPeriods: vi.fn(async (): Promise<unknown> => [
      { id: "p-new-a", source: "system", team_id: 10, result_status: "published", published_at: "2026-11-28T10:00:00Z" },
      { id: "p-new-b", source: "system", team_id: 20, result_status: "published", published_at: "2026-11-28T10:00:00Z" },
      { id: "p-new-c", source: "system", team_id: 30, result_status: "pending", published_at: null },
      { id: "p-inv", source: "baseline_inventory", team_id: 40, result_status: "published", published_at: null },
    ]),
    listPeriodTotals: vi.fn(async (): Promise<unknown> => [
      { period_id: "p-new-a", total_score: "4.00", scored_count: 1 },
      { period_id: "p-new-b", total_score: "2.00", scored_count: 1 },
    ]),
    listProgramParticipantResults: vi.fn(async (): Promise<unknown> => [
      {
        period_id: "p-new-a",
        participant_id: "u1",
        competency_id: "c1",
        rater_type: null,
        rater_id: null,
        avg_score: "3.50",
        rater_count: 5,
        hidden_by_threshold: false,
      },
      {
        period_id: "p-new-b",
        participant_id: "u2",
        competency_id: "c1",
        rater_type: null,
        rater_id: null,
        avg_score: "4.50",
        rater_count: 5,
        hidden_by_threshold: true,
      },
    ]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("parseSprintParam", () => {
  it("yalnızca pozitif tam sayıyı kabul eder", () => {
    expect(parseSprintParam("12")).toBe(12);
    expect(parseSprintParam("0")).toBeNull();
    expect(parseSprintParam("-1")).toBeNull();
    expect(parseSprintParam("1.5")).toBeNull();
    expect(parseSprintParam("abc")).toBeNull();
    expect(parseSprintParam(["1", "2"])).toBeNull();
    expect(parseSprintParam(undefined)).toBeNull();
  });
});

describe("keepLatestPeriodPerTeam", () => {
  const period = (id: string, sprintId: number, teamId: number, publishedAt: string | null) => ({
    id,
    sprintId,
    teamId,
    published_at: publishedAt,
  });

  it("her sprint-ekip ikilisinden published_at'i en yeni olanı bırakır, sırayı korur", () => {
    const result = keepLatestPeriodPerTeam([
      period("a-new", 1, 10, "2026-12-10T09:00:00Z"),
      period("b", 1, 20, "2026-12-01T09:00:00Z"),
      period("a-old", 1, 10, "2026-12-01T09:00:00Z"),
      period("a-other-sprint", 2, 10, "2026-11-01T09:00:00Z"),
    ]);

    expect(result.map((p) => p.id)).toEqual(["a-new", "b", "a-other-sprint"]);
  });

  it("published_at boşsa en eski sayar, eşitlikte kimliği büyük olanı seçer", () => {
    expect(keepLatestPeriodPerTeam([period("x", 1, 10, null), period("y", 1, 10, "2026-12-01T09:00:00Z")]).map((p) => p.id)).toEqual(["y"]);
    expect(keepLatestPeriodPerTeam([period("b", 1, 10, null), period("a", 1, 10, null)]).map((p) => p.id)).toEqual(["b"]);
  });
});

describe("loadTeamResults", () => {
  it("yetki yoksa veri okumadan reddeder (AC1)", async () => {
    const deps = makeDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });

    const result = await loadTeamResults(null, deps);

    expect(result).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(deps.listPublishedPeriods).not.toHaveBeenCalled();
  });

  it("yalnızca yayımlanmış, sprinti ve ekibi olan dönemlerin sprintlerini yeniden eskiye listeler (AC1, AC2)", async () => {
    const deps = makeDeps();

    const result = await loadTeamResults(null, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sprints).toMatchObject([
      { id: 2, name: "Sprint 2" },
      { id: 1, name: "Sprint 1" },
    ]);
    expect(deps.listSprints).toHaveBeenCalledWith([1, 2]);
  });

  it("sprint seçilmediyse en yeni sprintin ekiplerini gösterir", async () => {
    const deps = makeDeps();

    const result = await loadTeamResults(null, deps);

    if (!result.ok) throw new Error(result.message);
    expect(result.data.selectedSprint).toMatchObject({ id: 2, name: "Sprint 2" });
    expect(deps.listPeriodResults).toHaveBeenCalledWith(["p-new-a", "p-new-b"]);
    expect(result.data.teams.map((t) => [t.teamName, t.overall])).toEqual([
      ["Squad Alfa", 3.8],
      ["Squad Beta", null],
    ]);
    expect(result.data.teams[0]?.competencies[0]?.relations[0]).toEqual({
      relation: "self",
      score: 4,
      participantCount: 1,
    });
  });

  it("seçilen sprintin ekiplerini gösterir (AC2)", async () => {
    const deps = makeDeps();

    const result = await loadTeamResults(1, deps);

    if (!result.ok) throw new Error(result.message);
    expect(result.data.selectedSprint).toMatchObject({ id: 1, name: "Sprint 1" });
    expect(deps.listParticipantResults).toHaveBeenCalledWith(["p-old-a"]);
  });

  it("envanter dönemlerini sprinti ve ekibi olsa da ekip sonuçlarına almaz", async () => {
    const deps = makeDeps({
      listPublishedPeriods: vi.fn(async (): Promise<unknown> => [
        { id: "p-sys", published_at: null, source: "system", sprint_id: 2, team_id: 10, result_status: "published" },
        { id: "p-inv", published_at: null, source: "baseline_inventory", sprint_id: 2, team_id: 20, result_status: "published" },
        { id: "p-end", published_at: null, source: "end_inventory", sprint_id: 2, team_id: 20, result_status: "published" },
      ]),
    });

    const result = await loadTeamResults(null, deps);

    if (!result.ok) throw new Error(result.message);
    expect(result.data.teams.map((t) => t.periodId)).toEqual(["p-sys"]);
  });

  it("aynı ekip sprintte iki kez yayımlandıysa yalnızca en son yayımlananı gösterir", async () => {
    const deps = makeDeps({
      listPublishedPeriods: vi.fn(async (): Promise<unknown> => [
        { id: "p-a2", published_at: "2026-12-10T09:00:00Z", source: "system", sprint_id: 2, team_id: 10, result_status: "published" },
        { id: "p-a1", published_at: "2026-12-01T09:00:00Z", source: "system", sprint_id: 2, team_id: 10, result_status: "published" },
        { id: "p-b", published_at: "2026-12-02T09:00:00Z", source: "system", sprint_id: 2, team_id: 20, result_status: "published" },
      ]),
    });

    const result = await loadTeamResults(null, deps);

    if (!result.ok) throw new Error(result.message);
    expect(result.data.teams.map((t) => t.periodId)).toEqual(["p-a2", "p-b"]);
    expect(deps.listPeriodResults).toHaveBeenCalledWith(["p-a2", "p-b"]);
    expect(deps.listParticipantResults).toHaveBeenCalledWith(["p-a2", "p-b"]);
  });

  it("yayımlanmış sonucu olmayan sprint seçilirse en yeni sprinte döner", async () => {
    const deps = makeDeps();

    const result = await loadTeamResults(3, deps);

    if (!result.ok) throw new Error(result.message);
    expect(result.data.selectedSprint?.id).toBe(2);
  });

  it("yayımlanmış dönem yoksa boş liste döner", async () => {
    const deps = makeDeps({ listPublishedPeriods: vi.fn(async (): Promise<unknown> => []) });

    const result = await loadTeamResults(null, deps);

    expect(result).toEqual({ ok: true, data: { sprints: [], selectedSprint: null, teams: [], programOverview: null } });
    expect(deps.listSprints).not.toHaveBeenCalled();
  });

  it("yetkinlik yoksa yetkinlik adlarını sorgulamaz", async () => {
    const deps = makeDeps({
      listParticipantResults: vi.fn(async (): Promise<unknown> => []),
      listProgramParticipantResults: vi.fn(async (): Promise<unknown> => []),
    });

    const result = await loadTeamResults(null, deps);

    expect(result.ok).toBe(true);
    expect(deps.listCompetencies).not.toHaveBeenCalled();
  });

  it("okuma hatasında kaydeder ve Türkçe mesaj döner", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ listPeriodResults: vi.fn(async () => Promise.reject(error)) });

    const result = await loadTeamResults(null, deps);

    expect(result).toEqual({ ok: false, message: TEAM_RESULTS_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("adds the Program Geneli section for the selected sprint (T6.3.1-02)", async () => {
    const deps = makeDeps();

    const result = await loadTeamResults(2, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(deps.listSprintPeriods).toHaveBeenCalledWith(2);
    // Envanter dönemi sayılmaz; yayımlanmamış ekip sayıya girer ama okunmaz.
    expect(deps.listPeriodTotals).toHaveBeenCalledWith(["p-new-a", "p-new-b"]);
    expect(result.data.programOverview).toEqual({
      teamCount: 3,
      publishedTeamCount: 2,
      overall: { average: 3, count: 2 },
      competencies: [{ competencyId: "c1", name: "İletişim", average: 3.5, count: 1 }],
    });
  });

  it("does not read scores when the sprint has no published team period", async () => {
    const deps = makeDeps({
      listSprintPeriods: vi.fn(async (): Promise<unknown> => [
        { id: "p-new-c", source: "system", team_id: 30, result_status: "approved", published_at: null },
      ]),
    });

    const result = await loadTeamResults(2, deps);

    // Program Geneli bu sprintin yayımlanmamış dönemini okumaz (sprint trendi yalnız yayımlanmış dönemleri okur).
    expect(deps.listPeriodTotals).not.toHaveBeenCalledWith(expect.arrayContaining(["p-new-c"]));
    expect(result.ok && result.data.programOverview).toEqual({
      teamCount: 1,
      publishedTeamCount: 0,
      overall: { average: null, count: 0 },
      competencies: [],
    });
  });

  it("seçili sprint dönemlerinin görevlerinden ekip katılımını türetir", async () => {
    const listPeriodAssignments = vi.fn(async (): Promise<unknown> => [
      { period_id: "p-new-a", rater_id: "u1", status: "completed", removed_at: null },
      { period_id: "p-new-a", rater_id: "u2", status: "pending", removed_at: null },
    ]);
    const result = await loadTeamResults(2, makeDeps({ listPeriodAssignments }));

    expect(listPeriodAssignments).toHaveBeenCalledWith(["p-new-a", "p-new-b"]);
    expect(result.ok && result.data.participationByPeriod).toEqual({ "p-new-a": { raterCount: 1, percent: 50 } });
  });

  it("görev okuyucusu verilmezse katılım alanını eklemez", async () => {
    const result = await loadTeamResults(2, makeDeps());
    expect(result.ok && "participationByPeriod" in result.data).toBe(false);
  });

  it("direktörde görevler boşken get_team_participation RPC verisinden katılım yüzdesini üretir", async () => {
    const listPeriodAssignments = vi.fn(async (): Promise<unknown> => []);
    const listTeamParticipation = vi.fn(async (): Promise<unknown> => [
      { period_id: "p-new-a", team_id: 10, assigned_count: 20, completed_count: 12, participation_rate: 60 },
      { period_id: "p-other", team_id: 99, assigned_count: 10, completed_count: 10, participation_rate: 100 },
    ]);
    const result = await loadTeamResults(2, makeDeps({ listPeriodAssignments, listTeamParticipation }));

    expect(listTeamParticipation).toHaveBeenCalledTimes(1);
    expect(result.ok && result.data.participationByPeriod).toEqual({
      "p-new-a": { raterCount: null, percent: 60 },
    });
  });
});
