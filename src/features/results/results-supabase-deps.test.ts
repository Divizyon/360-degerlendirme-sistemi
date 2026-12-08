// approveResultsAction'ın Supabase ve yetki bağlantısı (US 3.1.5); period-supabase-deps.test.ts düzeninde.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn<
    (
      resource: string,
      action: "create" | "read" | "update" | "delete",
      options?: { supabase?: ServerClient },
    ) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/auth/guard", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { approveResultsAction } from "./actions";
import { RESULT_MESSAGES } from "./messages";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

/**
 * Sahte client: sonuç tablolarındaki okumaları ve update çağrısını kaydeder.
 * `computed`: satırı olan sonuç tabloları (yoksa sonuç hesaplanmamış sayılır).
 */
function fakeClient(row: { id: string } | null, computed: string[] = ["period_results"]) {
  const calls = {
    resultReads: [] as { table: string; eq: [string, unknown] }[],
    schemas: [] as string[],
    tables: [] as string[],
    payloads: [] as Record<string, unknown>[],
    eq: [] as [string, unknown][],
    selects: [] as string[],
  };
  const updateChain = {
    eq: (col: string, val: unknown) => {
      calls.eq.push([col, val]);
      return updateChain;
    },
    select: (columns: string) => {
      calls.selects.push(columns);
      return { maybeSingle: async () => ({ data: row, error: null }) };
    },
  };
  const schema = vi.fn((name: string) => {
    calls.schemas.push(name);
    return {
      from: (table: string) => {
        calls.tables.push(table);
        return {
          select: () => ({
            eq: (col: string, val: unknown) => ({
              limit: async () => {
                calls.resultReads.push({ table, eq: [col, val] });
                return { data: computed.includes(table) ? [{ period_id: val }] : [], error: null };
              },
            }),
          }),
          update: (changes: Record<string, unknown>) => {
            calls.payloads.push(changes);
            return updateChain;
          },
        };
      },
    };
  });
  return { client: { schema } as unknown as ServerClient, schema, calls };
}

function allow(client: ServerClient) {
  mocks.requirePermission.mockResolvedValue({
    ok: true,
    user: { id: USER_ID, role: "program_ekibi" },
    supabase: client,
  });
}

describe("approveResultsAction Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks periods:update with the server client and writes nothing when denied", async () => {
    const { client, schema } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", { supabase: client });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("updates only a closed, pending period with approved_by and approved_at, then revalidates", async () => {
    const { client, calls } = fakeClient({ id: PERIOD_ID });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(calls.resultReads).toEqual([{ table: "period_results", eq: ["period_id", PERIOD_ID] }]);
    expect(calls.tables).toEqual(["period_results", "periods"]);
    expect(calls.payloads).toHaveLength(1);
    expect(calls.payloads[0]).toStrictEqual({
      result_status: "approved",
      approved_by: USER_ID,
      approved_at: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(calls.payloads[0].approved_at as string))).toBe(false);
    expect(calls.eq).toEqual([
      ["id", PERIOD_ID],
      ["status", "closed"],
      ["result_status", "pending"],
    ]);
    expect(calls.selects).toEqual(["id"]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("accepts results saved before period_results existed (participant_results only)", async () => {
    const { client, calls } = fakeClient({ id: PERIOD_ID }, ["participant_results"]);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await approveResultsAction(PERIOD_ID)).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(calls.resultReads.map((r) => r.table)).toEqual([
      "period_results",
      "participant_type_scores",
      "participant_results",
    ]);
  });

  it("refuses a never-computed period without updating, and refreshes the page", async () => {
    const { client, calls } = fakeClient({ id: PERIOD_ID }, []);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.resultsNotComputed });
    expect(calls.payloads).toEqual([]);
    expect(calls.tables).not.toContain("periods");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
  });

  it("refreshes the stale page when no row matched (not closed or already approved)", async () => {
    const { client } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.approveNotAllowed });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("does not revalidate for an invalid id", async () => {
    const { client } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await approveResultsAction("not-a-uuid")).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
