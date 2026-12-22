import { describe, expect, it } from "vitest";

import { keepComputedAt } from "./keep-computed-at";

const NOW = "2026-12-11T10:00:00.000Z";
const OLD = "2026-12-01T09:00:00+00:00";

const result = (participant: string, avg: number | null, extra: Record<string, unknown> = {}) => ({
  period_id: "p1",
  participant_id: participant,
  competency_id: "c1",
  rater_type: "teammate",
  rater_id: null,
  avg_score: avg,
  rater_count: 3,
  hidden_by_threshold: false,
  ...extra,
});

/** Veritabanından okunan eski satır: kimliği ve zamanıyla. */
const stored = (row: Record<string, unknown>) => ({ ...row, id: "x", computed_at: OLD });

describe("keepComputedAt", () => {
  it("keeps the old time for an unchanged row (AC3)", () => {
    const rows = keepComputedAt([result("a", 3.5)], [stored(result("a", 3.5))], NOW);
    expect(rows[0].computed_at).toBe(OLD);
  });

  it("uses now for a changed row (AC2)", () => {
    const rows = keepComputedAt([result("a", 4)], [{ ...result("a", 3.5), computed_at: OLD }], NOW);
    expect(rows[0].computed_at).toBe(NOW);
  });

  it("uses now for a new row and changes only the rows that changed", () => {
    const previous = [
      { ...result("a", 3.5), computed_at: OLD },
      { ...result("b", 2), computed_at: OLD },
    ];
    const rows = keepComputedAt([result("a", 3.5), result("b", 2.5), result("c", 1)], previous, NOW);
    expect(rows.map((row) => row.computed_at)).toEqual([OLD, NOW, NOW]);
  });

  it("treats a numeric value read back as text as the same number", () => {
    const rows = keepComputedAt([result("a", 3.5)], [{ ...result("a", "3.50" as unknown as number), computed_at: OLD }], NOW);
    expect(rows[0].computed_at).toBe(OLD);
  });

  it("notices a change from a score to an empty score", () => {
    const rows = keepComputedAt([result("a", null)], [{ ...result("a", 3.5), computed_at: OLD }], NOW);
    expect(rows[0].computed_at).toBe(NOW);
  });

  it("notices a change in the threshold flag", () => {
    const rows = keepComputedAt(
      [result("a", 3.5, { hidden_by_threshold: true })],
      [{ ...result("a", 3.5), computed_at: OLD }],
      NOW,
    );
    expect(rows[0].computed_at).toBe(NOW);
  });

  it("gives now to an old row that was hidden by the removed threshold when it is recomputed (PO, 22 Aralık 2026)", () => {
    // Eski dönem yeniden hesaplanınca hidden_by_threshold true → false olur; puan aynı kalsa da satır değişmiş sayılır.
    const rows = keepComputedAt(
      [result("a", 3.5, { rater_count: 2 })],
      [stored(result("a", 3.5, { rater_count: 2, hidden_by_threshold: true }))],
      NOW,
    );
    expect(rows[0].computed_at).toBe(NOW);
  });

  it("matches each old row to at most one new row", () => {
    const rows = keepComputedAt([result("a", 3.5), result("a", 3.5)], [{ ...result("a", 3.5), computed_at: OLD }], NOW);
    expect(rows.map((row) => row.computed_at)).toEqual([OLD, NOW]);
  });
});
