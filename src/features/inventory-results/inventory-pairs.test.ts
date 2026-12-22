import { describe, expect, it } from "vitest";

import { inventoryPeriodIds, selectInventoryPairs, type InventoryPeriodInfo } from "./inventory-pairs";

// Aynı ekipte (1) iki sprint çifti: Sprint 1 (b1/e1, sprint 122) ve Sprint 2 (b2/e2, sprint 236).
// Ekip 2'de eski tip çift: sprintsiz başlangıç (b0) ve sprintsiz bitiş (e0). Ekip 3'te karşı türü aynı sprintte
// olmayan çift: başlangıç sprint 122, bitiş sprint 236.
const row = (participant: string, team: number, baseline: string | null, end: string | null, score: number) => ({
  participant_id: participant,
  iteration_id: 97,
  team_id: team,
  baseline_period_id: baseline,
  end_period_id: end,
  section: "A",
  baseline_score: score,
});
const ROWS = [
  row("p1", 1, "b1", "e1", 2),
  row("p1", 1, "b2", "e2", 4),
  row("p2", 2, "b0", "e0", 3),
  row("p3", 3, "b1x", "e2x", 5),
  row("p4", 1, "b1", null, 1),
];
const PERIODS = new Map<string, InventoryPeriodInfo>([
  ["b1", { sprintId: 122, startsAt: "2026-12-03T09:00:00Z" }],
  ["e1", { sprintId: 122, startsAt: "2026-12-16T09:00:00Z" }],
  ["b2", { sprintId: 236, startsAt: "2026-12-18T09:00:00Z" }],
  ["e2", { sprintId: 236, startsAt: "2026-12-30T09:00:00Z" }],
  ["b0", { sprintId: null, startsAt: "2026-12-01T09:00:00Z" }],
  ["e0", { sprintId: null, startsAt: "2026-12-20T09:00:00Z" }],
  ["b1x", { sprintId: 122, startsAt: "2026-12-03T09:00:00Z" }],
  ["e2x", { sprintId: 236, startsAt: "2026-12-30T09:00:00Z" }],
]);
const scores = (rows: readonly (typeof ROWS)[number][]) => rows.map((r) => `${r.participant_id}:${r.baseline_score}`);

describe("selectInventoryPairs", () => {
  it("dönem kimlikleri tekil", () => {
    expect(inventoryPeriodIds(ROWS)).toEqual(["b1", "e1", "b2", "e2", "b0", "e0", "b1x", "e2x"]);
  });

  it("seçili sprint: o sprintin çifti; iki sprint ortalamaya karışmaz", () => {
    expect(scores(selectInventoryPairs(ROWS, PERIODS, { sprintId: 122, fallbackToLatest: false }))).toEqual([
      "p1:2",
      "p2:3",
      "p3:5",
      "p4:1",
    ]);
    expect(scores(selectInventoryPairs(ROWS, PERIODS, { sprintId: 236, fallbackToLatest: false }))).toEqual([
      "p1:4",
      "p2:3",
      "p3:5",
    ]);
  });

  it("sprint seçili değil ya da sprintte çifti yok: en son çift (fallback açıksa)", () => {
    expect(scores(selectInventoryPairs(ROWS, PERIODS, { sprintId: null, fallbackToLatest: false }))).toEqual([
      "p1:4",
      "p2:3",
      "p3:5",
      "p4:1",
    ]);
    expect(scores(selectInventoryPairs(ROWS, PERIODS, { sprintId: 999, fallbackToLatest: true }))).toEqual([
      "p1:4",
      "p2:3",
      "p3:5",
      "p4:1",
    ]);
    // Fallback kapalı: sprintte çifti olmayan kişi yok sayılır; sprintsiz eski çift yine gelir.
    expect(scores(selectInventoryPairs(ROWS, PERIODS, { sprintId: 999, fallbackToLatest: false }))).toEqual(["p2:3"]);
  });

  it("dönem bilgisi yoksa satırlar sprintsiz sayılır (eski davranış: tek çift)", () => {
    expect(scores(selectInventoryPairs([row("p9", 1, "x", "y", 2)], new Map(), { sprintId: 122, fallbackToLatest: false }))).toEqual([
      "p9:2",
    ]);
  });
});
