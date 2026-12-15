// deg360.team_results yazımı: iki yazma yolunun ortak fonksiyonu. Dönemin bütün satırları silinip yeniden yazılır.
import { describe, expect, it } from "vitest";

import type { TeamResultInsert } from "./build-team-results";
import { replaceTeamResults } from "./write-team-results";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const NOW = "2026-12-08T17:00:00.000Z";
const OLD = "2026-12-01T09:00:00+00:00";

type Call = { op: string; payload?: unknown; filters: [string, unknown][] };

function fakeDb(stored: unknown[] = [], error: { message: string } | null = null) {
  const calls: Call[] = [];
  const start = (op: string, payload?: unknown) => {
    const call: Call = { op, payload, filters: [] };
    calls.push(call);
    const chain = {
      eq: (col: string, val: unknown) => (call.filters.push([col, val]), chain),
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: error || op !== "select" ? null : stored, error }),
    };
    return chain;
  };
  const db = {
    from: (table: string) => {
      expect(table).toBe("team_results");
      return { select: () => start("select"), delete: () => start("delete"), insert: (p: unknown) => start("insert", p) };
    },
  };
  return { db: db as unknown as Parameters<typeof replaceTeamResults>[0], calls };
}

const row: TeamResultInsert = {
  period_id: PERIOD_ID,
  team_id: 7,
  competency_id: "c1",
  avg_score: 4,
  rater_count: 3,
  self_avg: null,
  others_avg: null,
};

describe("replaceTeamResults", () => {
  it("deletes the period's rows, then inserts the new ones with computed_at", async () => {
    const fake = fakeDb();

    await replaceTeamResults(fake.db, PERIOD_ID, [row], NOW);

    expect(fake.calls.map((c) => c.op)).toEqual(["select", "delete", "insert"]);
    expect(fake.calls[1].filters).toEqual([["period_id", PERIOD_ID]]);
    expect(fake.calls[2].payload).toEqual([{ ...row, computed_at: NOW }]);
  });

  it("deletes the stale row and inserts nothing when no row qualifies any more", async () => {
    const fake = fakeDb([{ ...row, id: "old", computed_at: OLD }]);

    await replaceTeamResults(fake.db, PERIOD_ID, [], NOW);

    expect(fake.calls.map((c) => c.op)).toEqual(["select", "delete"]);
  });

  it("keeps computed_at of an unchanged row and renews a changed one", async () => {
    const fake = fakeDb([
      { ...row, id: "a", computed_at: OLD },
      { ...row, competency_id: "c2", avg_score: 3, id: "b", computed_at: OLD },
    ]);

    await replaceTeamResults(fake.db, PERIOD_ID, [row, { ...row, competency_id: "c2", avg_score: 3.5 }], NOW);

    expect(fake.calls[2].payload).toEqual([
      { ...row, computed_at: OLD },
      { ...row, competency_id: "c2", avg_score: 3.5, computed_at: NOW },
    ]);
  });

  it("stops at a database error without deleting", async () => {
    const fake = fakeDb([], { message: "denied" });

    await expect(replaceTeamResults(fake.db, PERIOD_ID, [row], NOW)).rejects.toThrow("denied");
    expect(fake.calls.map((c) => c.op)).toEqual(["select"]);
  });
});
