// Sonuç Server Action'larının Supabase ve yetki bağlantısı (US 3.1.5, 3.1.6, 3.1.7); period-supabase-deps.test.ts düzeninde.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";
import type { Role } from "@/lib/auth/roles";
import { PARTICIPANT_RATER_TYPES } from "@/lib/rater-types";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn<
    (
      resource: string,
      action: "create" | "read" | "update" | "delete",
      options?: { supabase?: ServerClient },
    ) => Promise<AuthResult>
  >(),
  requireRole: vi.fn<
    (allowed: readonly Role[], options?: { supabase?: ServerClient }) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requirePermission: mocks.requirePermission,
  requireRole: mocks.requireRole,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  approveResultsAction,
  autoComputeResultsAction,
  computeResultsAction,
  publishResultsAction,
  sendBulkRemindersAction,
  sendReminderAction,
  unpublishResultsAction,
} from "./actions";
import { RESULT_MESSAGES } from "./messages";
import { recalculateResultsDeps } from "./recalculate-results-deps";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

/**
 * Sahte client'ların deg360 rpc çağrıları (US 3.2.3: log_access_denied). Her sahte client kurulurken sıfırlanır;
 * `error` verilirse rpc bu hatayı döndürür.
 */
const rpc = { calls: [] as [string, unknown][], error: null as { message: string } | null };

function resetRpc() {
  rpc.calls = [];
  rpc.error = null;
}

async function recordRpc(fn: string, args: unknown) {
  rpc.calls.push([fn, args]);
  return { data: null, error: rpc.error };
}

/**
 * Sahte client: sonuç tablolarındaki okumaları ve update çağrısını kaydeder.
 * `computed`: satırı olan sonuç tabloları (yoksa sonuç hesaplanmamış sayılır).
 */
function fakeClient(row: { id: string } | null, computed: string[] = ["period_results"]) {
  resetRpc();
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
      rpc: recordRpc,
      from: (table: string) => {
        calls.tables.push(table);
        return {
          select: () => {
            const filters: [string, unknown][] = [];
            const read = async () => {
              calls.resultReads.push({ table, eq: filters[0] });
              return { data: computed.includes(table) ? [{ period_id: PERIOD_ID }] : [], error: null };
            };
            const chain = {
              eq: (col: string, val: unknown) => {
                filters.push([col, val]);
                return chain;
              },
              not: () => chain,
              is: read,
              limit: read,
            };
            return chain;
          },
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
    const { client, calls } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: client,
      audit: { resource: "approve_results", periodId: PERIOD_ID },
    });
    expect(calls.tables).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  // US 3.2.3 AC3: requirePermission logs the denial once under the old name; the action does not log again.
  it("leaves the log to lib/auth: passes the raw id and writes no log row itself", async () => {
    const { client } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);

    for (const message of [AUTH_MESSAGES.forbidden, AUTH_MESSAGES.noRole, AUTH_MESSAGES.notSignedIn]) {
      mocks.requirePermission.mockResolvedValue({ ok: false, message });
      expect(await approveResultsAction("../baska-donem")).toEqual({ ok: false, message });
    }
    expect(mocks.requirePermission).toHaveBeenLastCalledWith("periods", "update", {
      supabase: client,
      audit: { resource: "approve_results", periodId: "../baska-donem" },
    });
    expect(rpc.calls).toEqual([]);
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
    // Yetkili kullanıcıda red kaydı yok.
    expect(rpc.calls).toEqual([]);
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

  // CU-z8r3fecdtp: such a period has no computed rows; its completed answers are the result.
  it("approves an inventory whose questions come from the set when it has answers", async () => {
    const { client, calls } = fakeClient({ id: PERIOD_ID }, ["period_questions", "assignments"]);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await approveResultsAction(PERIOD_ID)).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(calls.payloads).toHaveLength(1);
  });

  it.each([["period_questions"], ["assignments"]])(
    "refuses when only %s has rows: set questions and answers are both needed",
    async (table) => {
      const { client, calls } = fakeClient({ id: PERIOD_ID }, [table]);
      mocks.createClient.mockResolvedValue(client);
      allow(client);

      expect(await approveResultsAction(PERIOD_ID)).toEqual({
        ok: false,
        message: RESULT_MESSAGES.resultsNotComputed,
      });
      expect(calls.payloads).toEqual([]);
    },
  );

  it("refreshes the stale page when no row matched (not closed or already approved)", async () => {
    const { client } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await approveResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.approveNotAllowed });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    // Yetkili kullanıcıda red kaydı yok.
    expect(rpc.calls).toEqual([]);
  });

  it("does not revalidate for an invalid id", async () => {
    const { client } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await approveResultsAction("not-a-uuid")).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

/**
 * Yayın için sahte client: periods update'i, atama okumasını ve bildirim eklemesini kaydeder.
 */
function fakePublishClient(options: {
  row: { id: string } | null;
  ratees?: string[];
  insertError?: { message: string } | null;
}) {
  resetRpc();
  const calls = {
    tables: [] as string[],
    payloads: [] as Record<string, unknown>[],
    updateEq: [] as [string, unknown][],
    assignmentFilters: [] as [string, string, unknown][],
    inserted: [] as unknown[],
  };
  const updateChain = {
    eq: (col: string, val: unknown) => {
      calls.updateEq.push([col, val]);
      return updateChain;
    },
    select: () => ({ maybeSingle: async () => ({ data: options.row, error: null }) }),
  };
  const assignmentChain = {
    eq: (col: string, val: unknown) => {
      calls.assignmentFilters.push(["eq", col, val]);
      return assignmentChain;
    },
    is: (col: string, val: unknown) => {
      calls.assignmentFilters.push(["is", col, val]);
      return assignmentChain;
    },
    in: async (col: string, val: unknown) => {
      calls.assignmentFilters.push(["in", col, val]);
      return { data: (options.ratees ?? []).map((id) => ({ ratee_id: id })), error: null };
    },
  };
  const schema = vi.fn(() => ({
    rpc: recordRpc,
    from: (table: string) => {
      calls.tables.push(table);
      return {
        update: (changes: Record<string, unknown>) => {
          calls.payloads.push(changes);
          return updateChain;
        },
        select: () => assignmentChain,
        insert: async (rows: unknown) => {
          calls.inserted.push(rows);
          return { data: null, error: options.insertError ?? null };
        },
      };
    },
  }));
  return { client: { schema } as unknown as ServerClient, schema, calls };
}

describe("publishResultsAction Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("checks periods:update with the server client and writes nothing when denied", async () => {
    const { client, calls } = fakePublishClient({ row: null });
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await publishResultsAction(PERIOD_ID)).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: client,
      audit: { resource: "publish_results", periodId: PERIOD_ID },
    });
    expect(calls.tables).toEqual([]);
    expect(calls.inserted).toEqual([]);
    // Logged once inside lib/auth, not here (US 3.2.3 AC3).
    expect(rpc.calls).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("publishes only a closed, approved period, notifies each participant once and revalidates", async () => {
    const { client, calls } = fakePublishClient({ row: { id: PERIOD_ID }, ratees: ["p1", "p2", "p1"] });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await publishResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID, notifiedCount: 2, warning: null } });
    expect(calls.tables).toEqual(["periods", "assignments", "notifications"]);
    expect(calls.payloads).toStrictEqual([{ result_status: "published", published_at: expect.any(String) }]);
    expect(Number.isNaN(Date.parse(calls.payloads[0].published_at as string))).toBe(false);
    expect(calls.updateEq).toEqual([
      ["id", PERIOD_ID],
      ["status", "closed"],
      ["result_status", "approved"],
    ]);
    expect(calls.assignmentFilters).toEqual([
      ["eq", "period_id", PERIOD_ID],
      ["is", "removed_at", null],
      ["in", "rater_type", ["self", "teammate", "mentor", "program_team"]],
    ]);
    expect(calls.inserted).toEqual([
      [
        { user_id: "p1", period_id: PERIOD_ID, kind: "results_published" },
        { user_id: "p2", period_id: PERIOD_ID, kind: "results_published" },
      ],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    // Yetkili kullanıcıda red kaydı yok.
    expect(rpc.calls).toEqual([]);
  });

  it("keeps the publication and warns when the notification insert fails", async () => {
    const { client, calls } = fakePublishClient({
      row: { id: PERIOD_ID },
      ratees: ["p1"],
      insertError: { message: "rls" },
    });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    const result = await publishResultsAction(PERIOD_ID);

    expect(result).toEqual({
      ok: true,
      data: { id: PERIOD_ID, notifiedCount: null, warning: RESULT_MESSAGES.notificationsFailed },
    });
    expect(calls.payloads).toHaveLength(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
  });

  it("refuses without notifying when the period is not approved, and refreshes the stale page", async () => {
    const { client, calls } = fakePublishClient({ row: null, ratees: ["p1"] });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await publishResultsAction(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.publishNotAllowed });
    expect(calls.tables).toEqual(["periods"]);
    expect(calls.inserted).toEqual([]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
  });
});

/** Yayından kaldırma için sahte client: periods update'ini ve diğer tablolara erişimi kaydeder. */
function fakeUnpublishClient(row: { id: string } | null) {
  resetRpc();
  const calls = {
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
      rpc: recordRpc,
      from: (table: string) => {
        calls.tables.push(table);
        return {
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

describe("unpublishResultsAction Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks periods:update with the server client and writes nothing when denied", async () => {
    const { client, calls } = fakeUnpublishClient(null);
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await unpublishResultsAction(PERIOD_ID)).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: client,
      audit: { resource: "unpublish_results", periodId: PERIOD_ID },
    });
    expect(calls.tables).toEqual([]);
    expect(calls.payloads).toEqual([]);
    // Logged once inside lib/auth, not here (US 3.2.3 AC3).
    expect(rpc.calls).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("unpublishes only a closed, published period, keeps the approval, sends nothing and revalidates", async () => {
    const { client, calls } = fakeUnpublishClient({ id: PERIOD_ID });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await unpublishResultsAction(PERIOD_ID)).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(calls.schemas).toEqual(["deg360"]);
    // Yalnızca periods güncellenir: bildirim eklenmez ve silinmez.
    expect(calls.tables).toEqual(["periods"]);
    // approved_by ve approved_at payload'da yok: onay bilgisi korunur (AC4).
    expect(calls.payloads).toStrictEqual([{ result_status: "approved", published_at: null }]);
    expect(calls.eq).toEqual([
      ["id", PERIOD_ID],
      ["status", "closed"],
      ["result_status", "published"],
    ]);
    expect(calls.selects).toEqual(["id"]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    // Yetkili kullanıcıda red kaydı yok.
    expect(rpc.calls).toEqual([]);
  });

  it("refuses when the period is not published and refreshes the stale page", async () => {
    const { client } = fakeUnpublishClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await unpublishResultsAction(PERIOD_ID)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.unpublishNotAllowed,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/sonuclar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    // Yetkili kullanıcıda red kaydı yok.
    expect(rpc.calls).toEqual([]);
  });

  it("does not revalidate for an invalid id", async () => {
    const { client, schema } = fakeUnpublishClient(null);
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await unpublishResultsAction("not-a-uuid")).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

/**
 * Hesaplama için sahte client: oturum (getClaims) ve ortak.has_permission sessionDeps üzerinden okunur.
 * `permitted`: participant_results:create izni. Okunan dönem yoktur (getPeriod null döner).
 */
function fakeComputeClient({ signedIn = true, permitted }: { signedIn?: boolean; permitted: boolean }) {
  resetRpc();
  const calls = { permissions: [] as [string, unknown][], tables: [] as string[] };
  const client = {
    auth: {
      getClaims: async () =>
        signedIn ? { data: { claims: { sub: USER_ID } }, error: null } : { data: null, error: null },
    },
    schema: (name: string) => {
      if (name === "ortak") {
        return {
          rpc: async (fn: string, args: unknown) => {
            calls.permissions.push([fn, args]);
            return { data: permitted, error: null };
          },
        };
      }
      return {
        rpc: recordRpc,
        from: (table: string) => {
          calls.tables.push(table);
          const chain = {
            select: () => chain,
            eq: () => chain,
            maybeSingle: async () => ({ data: null, error: null }),
          };
          return chain;
        },
      };
    },
  } as unknown as ServerClient;
  return { client, calls };
}

describe("computeResultsAction Supabase/auth wiring (US 3.2.3 AC3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks participant_results:create via requirePermission, reads nothing and leaves logging to lib/auth", async () => {
    const { client, calls } = fakeComputeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await computeResultsAction(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(mocks.requirePermission).toHaveBeenCalledWith("participant_results", "create", {
      supabase: client,
      audit: { resource: "compute_results", periodId: PERIOD_ID },
    });
    expect(calls.tables).toEqual([]);
    expect(rpc.calls).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("passes invalid id to requirePermission and writes no log row itself", async () => {
    const { client } = fakeComputeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await computeResultsAction("../baska-donem")).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(mocks.requirePermission).toHaveBeenCalledWith("participant_results", "create", {
      supabase: client,
      audit: { resource: "compute_results", periodId: "../baska-donem" },
    });
    expect(rpc.calls).toEqual([]);
  });

  it("does not call requirePermission when signed out, and proceeds when allowed", async () => {
    const signedOut = fakeComputeClient({ signedIn: false, permitted: false });
    mocks.createClient.mockResolvedValue(signedOut.client);
    expect(await computeResultsAction(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.notSignedIn });
    expect(mocks.requirePermission).not.toHaveBeenCalled();
    expect(rpc.calls).toEqual([]);

    const allowed = fakeComputeClient({ permitted: true });
    mocks.createClient.mockResolvedValue(allowed.client);
    allow(allowed.client);
    expect(await computeResultsAction(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(allowed.calls.tables).toEqual(["periods"]);
    expect(rpc.calls).toEqual([]);
  });

  it("computeResultsAction queries assignments with removed_at IS NULL and uses start/finish computation lock RPCs", async () => {
    resetRpc();
    const assignmentFilters: [string, string, unknown][] = [];
    const deg360Rpcs: [string, unknown][] = [];
    let assignmentSelect: string | null = null;
    const teamResultOps: string[] = [];

    const fakeSupabase = {
      auth: {
        getClaims: async () => ({ data: { claims: { sub: USER_ID } }, error: null }),
      },
      schema: (name: string) => {
        if (name === "ortak") {
          return {
            rpc: async () => ({ data: true, error: null }),
          };
        }
        return {
          rpc: async (fn: string, args: unknown) => {
            deg360Rpcs.push([fn, args]);
            if (fn === "start_result_computation") return { data: true, error: null };
            if (fn === "finish_result_computation") return { data: null, error: null };
            return { data: [], error: null };
          },
          from: (table: string) => {
            if (table === "periods") {
              return {
                select: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: { status: "closed", result_status: "pending", team_id: 7 },
                      error: null,
                    }),
                  }),
                }),
              };
            }
            if (table === "assignments") {
              return {
                select: (cols: string) => {
                  assignmentSelect = cols;
                  const chain = {
                    eq: (col: string, val: unknown) => {
                      assignmentFilters.push(["eq", col, val]);
                      return chain;
                    },
                    is: (col: string, val: unknown) => {
                      assignmentFilters.push(["is", col, val]);
                      return chain;
                    },
                    in: async (col: string, val: unknown) => {
                      assignmentFilters.push(["in", col, val]);
                      return { data: [], error: null };
                    },
                  };
                  return chain;
                },
              };
            }
            if (table === "period_type_weights") {
              return {
                select: () => ({
                  eq: async () => ({
                    data: [{ evaluation_type: "teammate", weight: 100 }],
                    error: null,
                  }),
                }),
              };
            }
            if (table === "participant_results" || table === "participant_type_scores") {
              return {
                // Eski satırlar computed_at'i korumak için önce okunur (US 5.1.3 AC3).
                select: () => ({
                  eq: async () => ({ data: [], error: null }),
                }),
                delete: () => ({
                  eq: async () => ({ data: null, error: null }),
                }),
                insert: async () => ({ data: null, error: null }),
              };
            }
            if (table === "team_results") {
              // Ekip ortalaması da yazılır: eski satırlar okunur, dönem için silinir (write-team-results.ts).
              return {
                select: () => ({
                  eq: async () => (teamResultOps.push("select"), { data: [], error: null }),
                }),
                delete: () => ({
                  eq: async () => (teamResultOps.push("delete"), { data: null, error: null }),
                }),
                insert: async () => (teamResultOps.push("insert"), { data: null, error: null }),
              };
            }
            if (table === "period_results") {
              return {
                select: () => ({
                  eq: async () => ({ data: [], error: null }),
                }),
                upsert: async () => ({ data: null, error: null }),
              };
            }
            return {
              select: () => ({
                eq: async () => ({ data: [], error: null }),
              }),
            };
          },
        };
      },
    } as unknown as ServerClient;

    mocks.createClient.mockResolvedValue(fakeSupabase);
    allow(fakeSupabase);

    const result = await computeResultsAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { participantCount: 0, scoredCount: 0 } });
    expect(teamResultOps).toEqual(["select", "delete"]);
    expect(assignmentSelect).toBe("ratee_id");
    expect(assignmentFilters).toEqual([
      ["eq", "period_id", PERIOD_ID],
      ["is", "removed_at", null],
      ["in", "rater_type", ["self", "teammate", "mentor", "program_team"]],
    ]);
    expect(deg360Rpcs).toEqual([
      ["start_result_computation", { p_period_id: PERIOD_ID }],
      ["get_period_scores", { p_period_id: PERIOD_ID }],
      ["finish_result_computation", { p_period_id: PERIOD_ID }],
    ]);
  });

  it("autoComputeResultsAction returns computeInProgress when start_result_computation returns false", async () => {
    const fakeSupabase = {
      auth: {
        getClaims: async () => ({ data: { claims: { sub: USER_ID } }, error: null }),
      },
      schema: (name: string) => {
        if (name === "ortak") {
          return { rpc: async () => ({ data: true, error: null }) };
        }
        return {
          rpc: async (fn: string) => {
            if (fn === "start_result_computation") return { data: false, error: null };
            return { data: null, error: null };
          },
          from: (table: string) => {
            if (table === "periods") {
              return {
                select: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: { status: "closed", result_status: "pending" },
                      error: null,
                    }),
                  }),
                }),
              };
            }
            return {
              select: () => ({
                eq: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            };
          },
        };
      },
    } as unknown as ServerClient;

    mocks.createClient.mockResolvedValue(fakeSupabase);
    allow(fakeSupabase);

    const result = await autoComputeResultsAction(PERIOD_ID);
    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.computeInProgress });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("recalculateResultsDeps().listParticipantIds queries assignments with removed_at IS NULL", async () => {
    const assignmentFilters: [string, string, unknown][] = [];
    let assignmentSelect: string | null = null;

    const fakeSupabase = {
      schema: (name: string) => {
        expect(name).toBe("deg360");
        return {
          from: (table: string) => {
            expect(table).toBe("assignments");
            return {
              select: (cols: string) => {
                assignmentSelect = cols;
                const chain = {
                  eq: (col: string, val: unknown) => {
                    assignmentFilters.push(["eq", col, val]);
                    return chain;
                  },
                  is: (col: string, val: unknown) => {
                    assignmentFilters.push(["is", col, val]);
                    return chain;
                  },
                  in: async (col: string, val: unknown) => {
                    assignmentFilters.push(["in", col, val]);
                    return { data: [{ ratee_id: "p1" }], error: null };
                  },
                };
                return chain;
              },
            };
          },
        };
      },
    } as unknown as ServerClient;

    mocks.createClient.mockResolvedValue(fakeSupabase);

    const rows = await recalculateResultsDeps().listParticipantIds(PERIOD_ID);

    expect(rows).toEqual([{ ratee_id: "p1" }]);
    expect(assignmentSelect).toBe("ratee_id");
    expect(assignmentFilters).toEqual([
      ["eq", "period_id", PERIOD_ID],
      ["is", "removed_at", null],
      ["in", "rater_type", ["self", "teammate", "mentor", "program_team"]],
    ]);
  });

  it("recalculateResultsDeps().canWriteResults delegates to requirePermission with audit options", async () => {
    const { client } = fakeComputeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await recalculateResultsDeps().canWriteResults(PERIOD_ID)).toBe(false);
    expect(mocks.requirePermission).toHaveBeenCalledWith("participant_results", "create", {
      supabase: client,
      audit: { resource: "recalculate_results", periodId: PERIOD_ID },
    });

    allow(client);
    expect(await recalculateResultsDeps().canWriteResults(PERIOD_ID)).toBe(true);
  });
});

describe("sendReminderAction Supabase/auth wiring (US 3.4.5, US 3.2.3 AC3)", () => {
  const TARGET_USER_ID = "00000000-0000-4000-8000-000000000002";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks program_ekibi role and leaves the denial log to lib/auth (US 3.2.3 AC3)", async () => {
    const { client, calls } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);

    for (const message of [AUTH_MESSAGES.forbidden, AUTH_MESSAGES.noRole, AUTH_MESSAGES.notSignedIn]) {
      mocks.requireRole.mockResolvedValue({ ok: false, message });
      expect(await sendReminderAction(PERIOD_ID, TARGET_USER_ID)).toEqual({ ok: false, message });
    }
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"], {
      supabase: client,
      audit: { resource: "send_reminder", periodId: PERIOD_ID },
    });

    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });
    await sendReminderAction("not-a-uuid", TARGET_USER_ID);
    expect(mocks.requireRole).toHaveBeenLastCalledWith(["program_ekibi"], {
      supabase: client,
      audit: { resource: "send_reminder", periodId: "not-a-uuid" },
    });
    expect(calls.tables).toEqual([]);
    expect(rpc.calls).toEqual([]);
  });
});

describe("sendBulkRemindersAction Supabase/auth wiring (US 8.2.1 AC1)", () => {
  const TARGET_ONE = "00000000-0000-4000-8000-000000000002";
  const TARGET_TWO = "00000000-0000-4000-8000-000000000003";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks program_ekibi role and writes nothing when denied", async () => {
    const { client, calls } = fakeClient(null);
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await sendBulkRemindersAction(PERIOD_ID)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"], {
      supabase: client,
      audit: { resource: "send_bulk_reminder", periodId: PERIOD_ID },
    });
    expect(calls.tables).toEqual([]);
  });

  it("inserts bulk reminder notifications in one query, updates assignments by participant filters, and revalidates paths", async () => {
    const notificationInserts: unknown[] = [];
    const assignmentSelectEq: [string, unknown][] = [];
    const assignmentSelectIs: [string, unknown][] = [];
    const notificationSelectEq: [string, unknown][] = [];
    const notificationSelectGte: [string, unknown][] = [];
    const assignmentUpdates: {
      payload: unknown;
      eq: [string, unknown][];
      inFilters: [string, unknown[]][];
      isFilters: [string, unknown][];
    }[] = [];

    const schema = vi.fn(() => ({
      rpc: recordRpc,
      from: (table: string) => {
        if (table === "periods") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: PERIOD_ID, status: "active" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "assignments") {
          return {
            select: () => {
              const chain = {
                eq: (col: string, val: unknown) => {
                  assignmentSelectEq.push([col, val]);
                  return chain;
                },
                is: (col: string, val: unknown) => {
                  assignmentSelectIs.push([col, val]);
                  return chain;
                },
                order: () => chain,
                range: async (from: number, to: number) => ({
                  data: [
                    {
                      id: "a-1",
                      rater_id: TARGET_ONE,
                      rater_type: "self",
                      status: "pending",
                      removed_at: null,
                      last_reminded_at: null,
                    },
                    {
                      id: "a-2",
                      rater_id: TARGET_TWO,
                      rater_type: "teammate",
                      status: "draft",
                      removed_at: null,
                      last_reminded_at: null,
                    },
                    {
                      id: "a-mentor",
                      rater_id: TARGET_TWO,
                      rater_type: "mentor",
                      status: "pending",
                      removed_at: null,
                      last_reminded_at: null,
                    },
                  ].slice(from, to + 1),
                  error: null,
                }),
              };
              return chain;
            },
            update: (payload: unknown) => {
              const eq: [string, unknown][] = [];
              const inFilters: [string, unknown[]][] = [];
              const isFilters: [string, unknown][] = [];
              const chain = {
                eq: (col: string, val: unknown) => {
                  eq.push([col, val]);
                  return chain;
                },
                in: (col: string, vals: unknown[]) => {
                  inFilters.push([col, vals]);
                  return chain;
                },
                is: async (col: string, val: unknown) => {
                  isFilters.push([col, val]);
                  assignmentUpdates.push({ payload, eq, inFilters, isFilters });
                  return { error: null };
                },
              };
              return chain;
            },
          };
        }
        if (table === "notifications") {
          return {
            select: () => {
              const chain = {
                eq: (col: string, val: unknown) => {
                  notificationSelectEq.push([col, val]);
                  return chain;
                },
                gte: (col: string, val: unknown) => {
                  notificationSelectGte.push([col, val]);
                  return chain;
                },
                order: () => chain,
                range: async () => ({ data: [], error: null }),
              };
              return chain;
            },
            insert: async (rows: unknown) => {
              notificationInserts.push(rows);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    }));

    const client = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: client,
    });

    const result = await sendBulkRemindersAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { sent: 2, skipped: 0 } });
    expect(assignmentSelectEq).toContainEqual(["period_id", PERIOD_ID]);
    expect(assignmentSelectIs).toContainEqual(["removed_at", null]);
    expect(notificationSelectEq).toEqual([
      ["period_id", PERIOD_ID],
      ["kind", "reminder"],
    ]);
    expect(notificationSelectGte).toEqual([
      ["created_at", expect.stringMatching(/T21:00:00\.000Z$/)],
    ]);
    expect(notificationInserts).toHaveLength(1);
    expect(notificationInserts[0]).toEqual([
      {
        user_id: TARGET_ONE,
        period_id: PERIOD_ID,
        kind: "reminder",
        remaining_count: 1,
      },
      {
        user_id: TARGET_TWO,
        period_id: PERIOD_ID,
        kind: "reminder",
        remaining_count: 1,
      },
    ]);
    expect(assignmentUpdates).toHaveLength(1);
    expect(assignmentUpdates[0]).toEqual({
      payload: { last_reminded_at: expect.any(String) },
      eq: [["period_id", PERIOD_ID]],
      inFilters: [
        ["rater_id", [TARGET_ONE, TARGET_TWO]],
        ["rater_type", [...PARTICIPANT_RATER_TYPES]],
        ["status", ["pending", "draft"]],
      ],
      isFilters: [["removed_at", null]],
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ilerleme");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/degerlendirmelerim");
  });
});
