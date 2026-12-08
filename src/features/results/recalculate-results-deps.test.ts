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

function fakeClient(error: { message: string } | null = null) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const start = (op: string, payload?: unknown) => {
      const call: Call = { table, op, payload, filters: [] };
      calls.push(call);
      const chain = {
        eq: (col: string, val: unknown) => (call.filters.push(["eq", col, val]), chain),
        in: (col: string, val: unknown) => (call.filters.push(["in", col, val]), chain),
        then: (resolve: (value: { data: null; error: typeof error }) => unknown) => resolve({ data: null, error }),
      };
      return chain;
    };
    return {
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
};

describe("recalculateResultsDeps().replaceParticipantResults", () => {
  beforeEach(() => mocks.createClient.mockReset());

  it("replaces only the given participants, then updates the summary and results_updated_at", async () => {
    const fake = fakeClient();
    mocks.createClient.mockResolvedValue(fake.client);

    await recalculateResultsDeps().replaceParticipantResults(PERIOD_ID, [P1], rows, UPDATED_AT);

    expect(fake.calls.map((c) => `${c.op} ${c.table}`)).toEqual([
      "delete participant_results",
      "delete participant_type_scores",
      "insert participant_results",
      "insert participant_type_scores",
      "upsert period_results",
      "update periods",
    ]);
    for (const call of fake.calls.slice(0, 2)) {
      expect(call.filters).toEqual([
        ["eq", "period_id", PERIOD_ID],
        ["in", "participant_id", [P1]],
      ]);
    }
    expect(fake.calls[2].payload).toEqual([{ ...rows.participantResults[0], computed_at: UPDATED_AT }]);
    expect(fake.calls[3].payload).toEqual([{ ...rows.typeScores[0], computed_at: UPDATED_AT }]);
    expect(fake.calls[4].payload).toEqual({ ...rows.periodResult, computed_at: UPDATED_AT });
    expect(fake.calls[5]).toEqual({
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
      { ...rows, participantResults: [], typeScores: [] },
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
    expect(fake.calls).toHaveLength(1);
  });
});
