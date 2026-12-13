// Düzeltme sonrası güncellemenin Supabase bağlantısı (T3.1.4-1): yalnızca düzeltilen katılımcıların
// satırları silinir ve yazılır, dönem özeti ve results_updated_at güncellenir.
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn<() => Promise<unknown>>() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { recalculateResultsDeps } from "./recalculate-results-deps";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const P1 = "00000000-0000-4000-8000-000000000001";
const UPDATED_AT = "2026-12-08T17:00:00.000Z";

type Call = { table: string; op: string; payload?: unknown; filters: [string, string, unknown][] };

/** `stored`: select'in döndürdüğü eski satırlar (computed_at'i korumak için okunur, US 5.1.3 AC3). */
function fakeClient(error: { message: string } | null = null, stored: Record<string, unknown[]> = {}) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const start = (op: string, payload?: unknown) => {
      const call: Call = { table, op, payload, filters: [] };
      calls.push(call);
      const data = op === "select" ? (stored[table] ?? []) : null;
      const chain = {
        eq: (col: string, val: unknown) => (call.filters.push(["eq", col, val]), chain),
        in: (col: string, val: unknown) => (call.filters.push(["in", col, val]), chain),
        then: (resolve: (value: { data: unknown; error: typeof error }) => unknown) =>
          resolve({ data: error ? null : data, error }),
      };
      return chain;
    };
    return {
      select: () => start("select"),
      delete: () => start("delete"),
      insert: (payload: unknown) => start("insert", payload),
      upsert: (payload: unknown) => start("upsert", payload),
      update: (payload: unknown) => start("update", payload),
    };
  };
  return { client: { schema: () => ({ from }) }, calls };
}

const rows = {
  participantResults: [{ period_id: PERIOD_ID, participant_id: P1, rater_count: 3, avg_score: 4 }],
  typeScores: [{ period_id: PERIOD_ID, participant_id: P1, evaluation_type: null, score: 4 }],
  periodResult: { period_id: PERIOD_ID, total_score: 4, average_score: 4, scored_count: 1, unscored_count: 0 },
  teamResults: [
    { period_id: PERIOD_ID, team_id: 7, competency_id: "c1", avg_score: 4, rater_count: 3, self_avg: null, others_avg: null },
  ],
};

describe("recalculateResultsDeps().replaceParticipantResults", () => {
  beforeEach(() => mocks.createClient.mockReset());

  it("replaces only the given participants, then updates the summary and results_updated_at", async () => {
    const fake = fakeClient();
    mocks.createClient.mockResolvedValue(fake.client);

    await recalculateResultsDeps().replaceParticipantResults(PERIOD_ID, [P1], rows, UPDATED_AT);

    expect(fake.calls.map((c) => `${c.op} ${c.table}`)).toEqual([
      "select participant_results",
      "select participant_type_scores",
      "select period_results",
      "delete participant_results",
      "delete participant_type_scores",
      "insert participant_results",
      "insert participant_type_scores",
      "upsert period_results",
      "select team_results",
      "delete team_results",
      "insert team_results",
      "update periods",
    ]);
    for (const call of [...fake.calls.slice(0, 2), ...fake.calls.slice(3, 5)]) {
      expect(call.filters).toEqual([
        ["eq", "period_id", PERIOD_ID],
        ["in", "participant_id", [P1]],
      ]);
    }
    expect(fake.calls[5].payload).toEqual([{ ...rows.participantResults[0], computed_at: UPDATED_AT }]);
    expect(fake.calls[6].payload).toEqual([{ ...rows.typeScores[0], computed_at: UPDATED_AT }]);
    expect(fake.calls[7].payload).toEqual({ ...rows.periodResult, computed_at: UPDATED_AT });
    // Ekip satırları katılımcıyla sınırlanmaz: dönemin tamamı silinip yeniden yazılır.
    expect(fake.calls[8]).toMatchObject({ table: "team_results", op: "select", filters: [["eq", "period_id", PERIOD_ID]] });
    expect(fake.calls[9]).toMatchObject({ table: "team_results", op: "delete", filters: [["eq", "period_id", PERIOD_ID]] });
    expect(fake.calls[10].payload).toEqual([{ ...rows.teamResults[0], computed_at: UPDATED_AT }]);
    expect(fake.calls[11]).toEqual({
      table: "periods",
      op: "update",
      payload: { results_updated_at: UPDATED_AT },
      filters: [["eq", "id", PERIOD_ID]],
    });
  });

  it("skips empty inserts", async () => {
    const fake = fakeClient();
    mocks.createClient.mockResolvedValue(fake.client);

    await recalculateResultsDeps().replaceParticipantResults(
      PERIOD_ID,
      [P1],
      { ...rows, participantResults: [], typeScores: [], teamResults: [] },
      UPDATED_AT,
    );

    expect(fake.calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("stops at the first database error", async () => {
    const fake = fakeClient({ message: "denied" });
    mocks.createClient.mockResolvedValue(fake.client);

    await expect(
      recalculateResultsDeps().replaceParticipantResults(PERIOD_ID, [P1], rows, UPDATED_AT),
    ).rejects.toThrow("denied");
    expect(fake.calls.some((c) => c.op !== "select")).toBe(false);
  });

  it("keeps the old computed_at of unchanged rows and the period row (US 5.1.3 AC3)", async () => {
    const OLD = "2026-12-01T09:00:00+00:00";
    const fake = fakeClient(null, {
      participant_results: [{ ...rows.participantResults[0], id: "r1", computed_at: OLD }],
      participant_type_scores: [{ ...rows.typeScores[0], score: 3, id: "t1", computed_at: OLD }],
      period_results: [{ ...rows.periodResult, computed_at: OLD }],
    });
    mocks.createClient.mockResolvedValue(fake.client);

    await recalculateResultsDeps().replaceParticipantResults(PERIOD_ID, [P1], rows, UPDATED_AT);

    const payload = (op: string, table: string) => fake.calls.find((c) => c.op === op && c.table === table)?.payload;
    expect(payload("insert", "participant_results")).toEqual([{ ...rows.participantResults[0], computed_at: OLD }]);
    expect(payload("insert", "participant_type_scores")).toEqual([{ ...rows.typeScores[0], computed_at: UPDATED_AT }]);
    expect(payload("upsert", "period_results")).toEqual({ ...rows.periodResult, computed_at: OLD });
    expect(payload("update", "periods")).toEqual({ results_updated_at: UPDATED_AT });
  });

  it("deletes stale team rows even when no team row qualifies any more", async () => {
    const fake = fakeClient(null, { team_results: [{ ...rows.teamResults[0], id: "x", computed_at: "2026-12-01T09:00:00+00:00" }] });
    mocks.createClient.mockResolvedValue(fake.client);

    await recalculateResultsDeps().replaceParticipantResults(PERIOD_ID, [P1], { ...rows, teamResults: [] }, UPDATED_AT);

    expect(fake.calls.filter((c) => c.table === "team_results").map((c) => c.op)).toEqual(["select", "delete"]);
  });
});
