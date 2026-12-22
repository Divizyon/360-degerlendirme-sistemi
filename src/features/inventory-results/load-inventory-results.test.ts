import { describe, expect, it, vi } from "vitest";

import { INVENTORY_RESULTS_MESSAGES, loadInventoryResults, type LoadInventoryResultsDeps } from "./load-inventory-results";

const ROWS = [
  { participant_id: "p1", iteration_id: 97, team_id: 1, section: "A", section_position: 1, baseline_score: 2, end_score: 3, inventory_gap: 1, compared_question_count: 3 },
  { participant_id: "p2", iteration_id: 97, team_id: 1, section: "A", section_position: 1, baseline_score: 4, end_score: 4, inventory_gap: 0, compared_question_count: 3 },
  { participant_id: "p1", iteration_id: 90, team_id: 1, section: "A", section_position: 1, baseline_score: 1, end_score: 1, inventory_gap: 0, compared_question_count: 3 },
];

function deps(role: string, overrides: Partial<LoadInventoryResultsDeps> = {}): LoadInventoryResultsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, role })),
    listSectionProgress: vi.fn(async () => ROWS),
    listIterations: vi.fn(async () => [
      { id: 97, name: "2026 Güz" },
      { id: 90, name: "2026 Bahar" },
    ]),
    listTeams: vi.fn(async () => [{ id: 1, name: "Ekip Bir" }]),
    listUsers: vi.fn(async () => [
      { id: "p1", name: "Ada", surname: "Bir" },
      { id: "p2", name: "Can", surname: "İki" },
    ]),
    listPublishedSprintPeriods: vi.fn(async () => [{ id: "s1", sprint_id: 122, starts_at: "2026-11-01T00:00:00Z" }]),
    listPeriodParticipants: vi.fn(async () => [{ period_id: "s1", participant_id: "p1" }]),
    ...overrides,
  };
}

describe("loadInventoryResults", () => {
  it("program ekibi: en yeni iterasyon, kişi listesi ve sprint bağlantısı", async () => {
    const result = await loadInventoryResults(null, deps("program_ekibi"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.audience).toBe("program");
    expect(result.data.selectedIterationId).toBe(97);
    expect(result.data.iterations.map((item) => item.name)).toEqual(["2026 Güz", "2026 Bahar"]);
    expect(result.data.inventory?.people?.map((p) => [p.name, p.sprintId])).toEqual([
      ["Ada Bir", 122],
      ["Can İki", null],
    ]);
  });

  it("direktör: ortalamalar var, kişi listesi yok ve kullanıcı adları hiç okunmaz", async () => {
    const d = deps("direktor");
    const result = await loadInventoryResults(90, d);
    expect(result.ok && result.data.selectedIterationId).toBe(90);
    expect(result.ok && result.data.audience).toBe("director");
    expect(result.ok && result.data.inventory?.people).toBeNull();
    expect(result.ok && result.data.inventory?.overall.baseline).toBe(1);
    expect(d.listUsers).not.toHaveBeenCalled();
    expect(d.listPublishedSprintPeriods).not.toHaveBeenCalled();
    expect(d.listPeriodParticipants).not.toHaveBeenCalled();
  });

  it("bilinmeyen iterasyon en yeniye düşer; satır yoksa boş veri", async () => {
    const fallback = await loadInventoryResults(5, deps("program_ekibi"));
    expect(fallback.ok && fallback.data.selectedIterationId).toBe(97);

    const empty = await loadInventoryResults(null, deps("program_ekibi", { listSectionProgress: async () => [] }));
    expect(empty).toEqual({
      ok: true,
      data: { audience: "program", iterations: [], selectedIterationId: null, inventory: null },
    });
  });

  it("yetki reddi ve veritabanı hatası", async () => {
    const denied = await loadInventoryResults(null, deps("x", { authorize: async () => ({ ok: false, message: "Yetki yok" }) }));
    expect(denied).toEqual({ ok: false, message: "Yetki yok" });

    const logError = vi.fn();
    const failed = await loadInventoryResults(
      null,
      deps("program_ekibi", { listSectionProgress: async () => Promise.reject(new Error("db")), logError }),
    );
    expect(failed).toEqual({ ok: false, message: INVENTORY_RESULTS_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalled();
  });
});
