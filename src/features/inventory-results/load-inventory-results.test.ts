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

// Sprint 122 → ekip 1, sprint 123 → ekip 2 (iterasyon 97); sprint 80 → iterasyon 90.
const PERIODS = [
  { id: "s122", sprint_id: 122, team_id: 1, starts_at: "2026-12-03T09:00:00Z" },
  { id: "s123", sprint_id: 123, team_id: 2, starts_at: "2026-12-03T09:00:00Z" },
  { id: "s80", sprint_id: 80, team_id: 1, starts_at: "2026-03-01T09:00:00Z" },
];
const SPRINTS = [
  { id: 122, name: "Divizyon Günlüğü", starts_on: "2026-12-03", iteration_id: 97 },
  { id: 123, name: "360° Değerlendirme", starts_on: "2026-12-03", iteration_id: 97 },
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
    listTeams: vi.fn(async () => [
      { id: 1, name: "Ekip Bir" },
      { id: 2, name: "Ekip İki" },
    ]),
    listUsers: vi.fn(async () => [
      { id: "p1", name: "Ada", surname: "Bir" },
      { id: "p2", name: "Can", surname: "İki" },
    ]),
    listPeriodParticipants: vi.fn(async () => [
      { period_id: "s122", participant_id: "p1" },
      { period_id: "s123", participant_id: "p2" },
    ]),
    ...overrides,
  };
}

describe("buildResultSprints", () => {
  it("yeniden eskiye, ekipler ve tarih etiketiyle", () => {
    expect(buildResultSprints(PERIODS, SPRINTS)).toEqual([
      { id: 123, name: "360° Değerlendirme", dateLabel: "3 Ara", iterationId: 97, teamIds: [2] },
      { id: 122, name: "Divizyon Günlüğü", dateLabel: "3 Ara", iterationId: 97, teamIds: [1] },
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
  it("sprint seçili değil: en yeni sprintin iterasyonunda program geneli, bütün ekipler", async () => {
    const result = await loadInventoryResults({ sprintId: null, iterationId: null }, deps("program_ekibi"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.selectedSprint).toBeNull();
    expect(result.data.iterationId).toBe(97);
    expect(result.data.scopeLabel).toBe("Program geneli · 2026 Güz");
    expect(result.data.inventory?.teams.map((team) => team.teamName)).toEqual(["Ekip Bir", "Ekip İki"]);
    expect(result.data.inventory?.people?.map((p) => [p.name, p.sprintId])).toEqual([
      ["Ada Bir", 122],
      ["Can İki", 123],
    ]);
  });

  it("sprint seçili: o sprintin iterasyonu ve ekibiyle sınırlı", async () => {
    const result = await loadInventoryResults({ sprintId: 122, iterationId: 97 }, deps("program_ekibi"));
    if (!result.ok) throw new Error("ok değil");
    expect(result.data.selectedSprint?.id).toBe(122);
    expect(result.data.iterationId).toBe(97);
    expect(result.data.scopeLabel).toBe("Divizyon Günlüğü · 3 Ara");
    expect(result.data.inventory?.teams.map((team) => team.teamName)).toEqual(["Ekip Bir"]);
    expect(result.data.inventory?.people?.map((p) => p.name)).toEqual(["Ada Bir"]);
    expect(result.data.inventory?.overall).toMatchObject({ baseline: 2, end: 3, personCount: 1 });

    const old = await loadInventoryResults({ sprintId: 80, iterationId: null }, deps("program_ekibi"));
    expect(old.ok && old.data.iterationId).toBe(90);
    expect(old.ok && old.data.inventory?.people?.map((p) => p.participantId)).toEqual(["p3"]);
  });

  it("bilinmeyen sprint ya da başka dönemin sprinti: seçili dönemin program geneli", async () => {
    const result = await loadInventoryResults({ sprintId: 999, iterationId: 90 }, deps("program_ekibi"));
    expect(result.ok && result.data.selectedSprint).toBeNull();
    expect(result.ok && result.data.iterationId).toBe(90);
    expect(result.ok && result.data.scopeLabel).toBe("Program geneli · 2026 Bahar");

    const mismatch = await loadInventoryResults({ sprintId: 122, iterationId: 90 }, deps("program_ekibi"));
    expect(mismatch.ok && mismatch.data.selectedSprint).toBeNull();
    expect(mismatch.ok && mismatch.data.iterationId).toBe(90);
    expect(mismatch.ok && mismatch.data.iterations.map((item) => item.id)).toEqual([97, 90]);
  });

  it("direktör: ortalamalar var, kişi listesi yok; adlar ve katılımcılar okunmaz", async () => {
    const d = deps("direktor");
    const result = await loadInventoryResults({ sprintId: 123, iterationId: null }, d);
    expect(result.ok && result.data.audience).toBe("director");
    expect(result.ok && result.data.inventory?.people).toBeNull();
    expect(result.ok && result.data.inventory?.overall.baseline).toBe(4);
    expect(d.listUsers).not.toHaveBeenCalled();
    expect(d.listPeriodParticipants).not.toHaveBeenCalled();
  });

  it("envanter satırı yoksa boş; sprint listesi yine gelir", async () => {
    const empty = await loadInventoryResults(
      { sprintId: null, iterationId: null },
      deps("program_ekibi", { listSectionProgress: async () => [] }),
    );
    expect(empty.ok && empty.data.inventory).toBeNull();
    expect(empty.ok && empty.data.sprints).toHaveLength(3);
  });

  it("yetki reddi ve veritabanı hatası", async () => {
    const denied = await loadInventoryResults(
      { sprintId: null, iterationId: null },
      deps("x", { authorize: async () => ({ ok: false, message: "Yetki yok" }) }),
    );
    expect(denied).toEqual({ ok: false, message: "Yetki yok" });

    const logError = vi.fn();
    const failed = await loadInventoryResults(
      { sprintId: null, iterationId: null },
      deps("program_ekibi", { listSectionProgress: async () => Promise.reject(new Error("db")), logError }),
    );
    expect(failed).toEqual({ ok: false, message: INVENTORY_RESULTS_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalled();
  });
});
