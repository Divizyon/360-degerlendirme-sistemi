import { describe, expect, it, vi } from "vitest";

import {
  buildResultIterations,
  buildResultSprints,
  INVENTORY_RESULTS_MESSAGES,
  loadInventoryResults,
  type LoadInventoryResultsDeps,
} from "./load-inventory-results";

const r = (participant: string, team: number, baseline: number, end: number, iteration = 97) => ({
  participant_id: participant,
  iteration_id: iteration,
  team_id: team,
  section: "A",
  section_position: 1,
  baseline_score: baseline,
  end_score: end,
  inventory_gap: end - baseline,
  compared_question_count: 3,
});
const ROWS = [r("p1", 1, 2, 3), r("p2", 2, 4, 4), r("p3", 1, 1, 1, 90)];

// Sprint 1 (122, iterasyon 97) → ekip 1 ve 2; sprint 80 (iterasyon 90) → ekip 1.
const PERIODS = [
  { id: "p122a", sprint_id: 122, team_id: 1, starts_at: "2026-12-03T09:00:00Z" },
  { id: "p122b", sprint_id: 122, team_id: 2, starts_at: "2026-12-03T09:00:00Z" },
  { id: "p80", sprint_id: 80, team_id: 1, starts_at: "2026-03-01T09:00:00Z" },
];
const SPRINTS = [
  { id: 122, name: "Sprint 1", starts_on: "2026-12-03", iteration_id: 97 },
  { id: 80, name: "Bahar", starts_on: "2026-03-01", iteration_id: 90 },
];

function deps(role: string, overrides: Partial<LoadInventoryResultsDeps> = {}): LoadInventoryResultsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, role })),
    listSectionProgress: vi.fn(async () => ROWS),
    listResultPeriods: vi.fn(async () => PERIODS),
    listSprints: vi.fn(async () => SPRINTS),
    listIterations: vi.fn(async (ids: number[]) =>
      [
        { id: 97, name: "2026 Güz" },
        { id: 90, name: "2026 Bahar" },
      ].filter((it) => ids.includes(it.id)),
    ),
    listTeams: vi.fn(async (ids: number[]) =>
      [
        { id: 1, name: "Ekip Bir" },
        { id: 2, name: "Ekip İki" },
        { id: 3, name: "Ekip Üç" },
      ].filter((team) => ids.includes(team.id)),
    ),
    listUsers: vi.fn(async () => [
      { id: "p1", name: "Ada", surname: "Bir" },
      { id: "p2", name: "Can", surname: "İki" },
    ]),
    listInventoryPeriods: vi.fn(async () => []),
    listPeriodParticipants: vi.fn(async () => [
      { period_id: "p122a", participant_id: "p1" },
      { period_id: "p122b", participant_id: "p2" },
    ]),
    ...overrides,
  };
}

describe("buildResultSprints", () => {
  it("yeniden eskiye, ekipler ve tarih etiketiyle", () => {
    expect(buildResultSprints(PERIODS, SPRINTS)).toEqual([
      { id: 122, name: "Sprint 1", dateLabel: "3 Ara", iterationId: 97, teamIds: [1, 2] },
      { id: 80, name: "Bahar", dateLabel: "1 Mar", iterationId: 90, teamIds: [1] },
    ]);
  });
});

describe("buildResultIterations", () => {
  it("sprint dönemleri yeniden eskiye, ardından yalnız envanteri olan dönemler", () => {
    const sprints = buildResultSprints(PERIODS, SPRINTS);
    expect(buildResultIterations(sprints, [95, 97], new Map([[97, "2026 Güz"]]))).toEqual([
      { id: 97, name: "2026 Güz" },
      { id: 90, name: "İterasyon 90" },
      { id: 95, name: "İterasyon 95" },
    ]);
  });
});

describe("loadInventoryResults", () => {
  const scope = { sprintId: null, iterationId: null, teamId: null };

  it("varsayılan: en yeni sprint ve dönemi, Tüm ekipler (program geneli)", async () => {
    const result = await loadInventoryResults(scope, deps("program_ekibi"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.selectedSprint?.id).toBe(122);
    expect(result.data.selectedTeamId).toBeNull();
    expect(result.data.iterationId).toBe(97);
    expect(result.data.scopeLabel).toBe("Program geneli · 2026 Güz");
    expect(result.data.teams).toEqual([
      { id: 1, name: "Ekip Bir" },
      { id: 2, name: "Ekip İki" },
    ]);
    expect(result.data.inventory?.teams.map((team) => team.teamName)).toEqual(["Ekip Bir", "Ekip İki"]);
    expect(result.data.inventory?.people?.map((p) => [p.name, p.sprintId])).toEqual([
      ["Ada Bir", 122],
      ["Can İki", 122],
    ]);
  });

  it("ekip seçili: yalnız o ekip; sprintte olmayan ekip Tüm ekiplere düşer", async () => {
    const result = await loadInventoryResults({ sprintId: 122, iterationId: 97, teamId: 1 }, deps("program_ekibi"));
    if (!result.ok) throw new Error("ok değil");
    expect(result.data.selectedTeamId).toBe(1);
    expect(result.data.scopeLabel).toBe("Ekip Bir · Sprint 1");
    expect(result.data.inventory?.teams.map((team) => team.teamName)).toEqual(["Ekip Bir"]);
    expect(result.data.inventory?.people?.map((p) => p.name)).toEqual(["Ada Bir"]);
    expect(result.data.inventory?.overall).toMatchObject({ baseline: 2, end: 3, personCount: 1 });

    const missing = await loadInventoryResults({ sprintId: 122, iterationId: 97, teamId: 9 }, deps("program_ekibi"));
    expect(missing.ok && missing.data.selectedTeamId).toBeNull();
    expect(missing.ok && missing.data.inventory?.teams).toHaveLength(2);
  });

  it("sprint dönemi belirler; başka dönemin sprinti o dönemin en son sprintine düşer", async () => {
    const old = await loadInventoryResults({ sprintId: 80, iterationId: null, teamId: 1 }, deps("program_ekibi"));
    expect(old.ok && [old.data.iterationId, old.data.selectedSprint?.id, old.data.selectedTeamId]).toEqual([90, 80, 1]);
    expect(old.ok && old.data.inventory?.people?.map((p) => p.participantId)).toEqual(["p3"]);

    const mismatch = await loadInventoryResults({ sprintId: 122, iterationId: 90, teamId: null }, deps("program_ekibi"));
    expect(mismatch.ok && [mismatch.data.iterationId, mismatch.data.selectedSprint?.id]).toEqual([90, 80]);
    expect(mismatch.ok && mismatch.data.scopeLabel).toBe("Program geneli · 2026 Bahar");
    expect(mismatch.ok && mismatch.data.iterations.map((item) => item.id)).toEqual([97, 90]);
  });

  it("yayımlanmış sprinti olmayan envanter dönemi: sprint yok, dönemin program geneli", async () => {
    const result = await loadInventoryResults(
      { sprintId: null, iterationId: 95, teamId: null },
      deps("program_ekibi", { listSectionProgress: async () => [...ROWS, r("p4", 3, 2, 2, 95)] }),
    );
    expect(result.ok && [result.data.iterationId, result.data.selectedSprint, result.data.selectedTeamId]).toEqual([95, null, null]);
    expect(result.ok && result.data.inventory?.overall.personCount).toBe(1);
  });

  it("aynı ekipte iki sprint çifti: seçili sprintin çifti alınır, ortalamaya karışmaz", async () => {
    const pair = (baseline: number, end: number, b: string, e: string) => ({
      ...r("p1", 1, baseline, end),
      baseline_period_id: b,
      end_period_id: e,
    });
    const d = deps("program_ekibi", {
      listSectionProgress: async () => [pair(2, 3, "b1", "e1"), pair(4, 5, "b2", "e2"), r("p2", 2, 4, 4)],
      listInventoryPeriods: vi.fn(async () => [
        { id: "b1", sprint_id: 122, starts_at: "2026-12-03T09:00:00Z" },
        { id: "e1", sprint_id: 122, starts_at: "2026-12-16T09:00:00Z" },
        { id: "b2", sprint_id: 236, starts_at: "2026-12-18T09:00:00Z" },
        { id: "e2", sprint_id: 236, starts_at: "2026-12-30T09:00:00Z" },
      ]),
    });
    const result = await loadInventoryResults({ sprintId: 122, iterationId: 97, teamId: 1 }, d);
    if (!result.ok) throw new Error("ok değil");
    expect(result.data.inventory?.overall).toMatchObject({ baseline: 2, end: 3, personCount: 1 });
    expect(d.listInventoryPeriods).toHaveBeenCalledWith(["b1", "e1", "b2", "e2"]);
    // Sprintsiz (eski) satır her sprintte sayılır.
    const all = await loadInventoryResults({ sprintId: 122, iterationId: 97, teamId: null }, d);
    expect(all.ok && all.data.inventory?.overall.personCount).toBe(2);
  });

  it("direktör: ortalamalar var, kişi listesi yok; adlar ve katılımcılar okunmaz", async () => {
    const d = deps("direktor");
    const result = await loadInventoryResults({ sprintId: 122, iterationId: null, teamId: 2 }, d);
    expect(result.ok && result.data.audience).toBe("director");
    expect(result.ok && result.data.inventory?.people).toBeNull();
    expect(result.ok && result.data.inventory?.overall.baseline).toBe(4);
    expect(d.listUsers).not.toHaveBeenCalled();
    expect(d.listPeriodParticipants).not.toHaveBeenCalled();
  });

  it("envanter satırı yoksa boş; sprint listesi yine gelir", async () => {
    const empty = await loadInventoryResults(scope, deps("program_ekibi", { listSectionProgress: async () => [] }));
    expect(empty.ok && empty.data.inventory).toBeNull();
    expect(empty.ok && empty.data.sprints).toHaveLength(2);
  });

  it("yetki reddi ve veritabanı hatası", async () => {
    const denied = await loadInventoryResults(scope, deps("x", { authorize: async () => ({ ok: false, message: "Yetki yok" }) }));
    expect(denied).toEqual({ ok: false, message: "Yetki yok" });

    const logError = vi.fn();
    const failed = await loadInventoryResults(
      scope,
      deps("program_ekibi", { listSectionProgress: async () => Promise.reject(new Error("db")), logError }),
    );
    expect(failed).toEqual({ ok: false, message: INVENTORY_RESULTS_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalled();
  });
});
