import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<(allowed: readonly string[], options?: unknown) => Promise<AuthResult>>(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/auth/guard", () => ({ requireRole: mocks.requireRole }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getGrowthPageData } from "./data";

type Call = [method: string, ...args: unknown[]];
type Query = { table: string; calls: Call[] };

/** Records every query; each table answers with its rows (respecting .in("…", ids) on the key and .range). */
function fakeClient(tables: Record<string, Record<string, unknown>[]>) {
  const queries: Query[] = [];
  const from = (table: string) => {
    const query: Query = { table, calls: [] };
    queries.push(query);
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "not", "is", "in", "order", "range"]) {
      builder[method] = (...args: unknown[]) => {
        query.calls.push([method, ...args]);
        return builder;
      };
    }
    builder.then = (resolve: (value: unknown) => unknown) => {
      let rows = tables[table] ?? [];
      for (const [method, column, value] of query.calls) {
        if (method === "in") rows = rows.filter((row) => (value as unknown[]).includes(row[column as string]));
        if (method === "eq") rows = rows.filter((row) => row[column as string] === value);
        if (method === "is") rows = rows.filter((row) => (row[column as string] ?? null) === value);
      }
      const range = query.calls.find(([method]) => method === "range");
      if (range) rows = rows.slice(range[1] as number, (range[2] as number) + 1);
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    };
    return builder;
  };
  return { client: { schema: () => ({ from }) } as unknown as ServerClient, queries };
}

const PERSON = "00000000-0000-4000-8000-00000000000a";

function tables(periodCount: number) {
  const ids = Array.from({ length: periodCount }, (_, i) => `p${i}`);
  return {
    periods: ids.map((id, i) => ({ id, sprint_id: (i % 2) + 1, team_id: 1, result_status: "published" })),
    iterations: [{ id: 1, name: "Güz", starts_on: "2026-09-01", ends_on: "2026-12-31" }],
    sprints: [1, 2].map((id) => ({ id, name: `SPR-${id}`, iteration_id: 1, starts_on: `2026-10-0${id}` })),
    squads: [{ id: 1, name: "Ardıç" }],
    period_results: ids.map((id) => ({ period_id: id, total_score: 3, scored_count: 1 })),
    participant_type_scores: ids.flatMap((id) => [
      { period_id: id, participant_id: PERSON, evaluation_type: null, score: 3 },
      { period_id: id, participant_id: PERSON, evaluation_type: "mentor", score: 4 },
      { period_id: id, participant_id: PERSON, evaluation_type: "technical", score: 1 },
    ]),
    participant_results: ids.flatMap((id) =>
      [null, "teammate", "member_to_mentor"].map((rater_type) => ({
        period_id: id,
        participant_id: PERSON,
        competency_id: "c1",
        rater_type,
        rater_id: null,
        avg_score: 3,
        hidden_by_threshold: true, // few peers: the person must still be listed and averaged (PO, 22 Aralık)
      })),
    ),
    users: [{ id: PERSON, name: "Ada", surname: "Örnek" }],
    competencies: [{ id: "c1", name: "İletişim" }],
  };
}

describe("getGrowthPageData", () => {
  beforeEach(() => vi.clearAllMocks());

  it("is open to the program team only and queries nothing on a denial", async () => {
    const { client, queries } = fakeClient(tables(2));
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(await getGrowthPageData({})).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requireRole.mock.calls[0][0]).toEqual(["program_ekibi"]);
    expect(queries).toEqual([]);
  });

  it("reads published sprint periods, in chunks of ids and in pages", async () => {
    const { client, queries } = fakeClient(tables(150));
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: true } as AuthResult);

    const result = await getGrowthPageData({ tur: "sprint", a: "1", b: "2" });
    if (!result.ok || result.data.view !== "comparison" || !result.data.comparison) throw new Error("no comparison");
    const { comparison } = result.data;
    expect(comparison.first).toMatchObject({ title: "Güz · SPR-1", score: 3, participantCount: 1 });
    expect(comparison.competencies).toMatchObject([{ name: "İletişim", first: { score: 3 }, second: { score: 3 }, delta: 0 }]);
    expect(comparison.types.map((type) => type.first.score)).toEqual([null, null, 4, null]);

    const periods = queries.find((query) => query.table === "periods")?.calls;
    expect(periods).toContainEqual(["eq", "result_status", "published"]);
    expect(periods).toContainEqual(["not", "source", "in", "(baseline_inventory,end_inventory)"]);
    for (const { table, calls } of queries) {
      for (const [method, , ids] of calls) if (method === "in") expect((ids as unknown[]).length).toBeLessThanOrEqual(100);
      if (table.startsWith("participant_")) expect(calls.some(([method]) => method === "range")).toBe(true);
    }
  });
});
