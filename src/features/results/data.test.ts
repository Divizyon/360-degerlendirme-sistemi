// Sonuç ekranının Supabase bağlantısı: reddedilen erişimin kaydı (US 3.2.3 AC3); get-overall-completion.test.ts düzeninde.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn<() => Promise<ServerClient>>(),
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getResultsPageData } from "./data";
import { RESULT_MESSAGES } from "./messages";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";

/**
 * Sahte client: oturum (getClaims), ortak.has_permission ve deg360 çağrılarını kaydeder.
 * `permitted`: participant_results:read izni. Okunan dönem yoktur (getPeriod null döner).
 */
function fakeClient({
  signedIn = true,
  permitted,
  periodRow = null,
  rpcError = null,
}: {
  signedIn?: boolean;
  permitted: boolean | ((resource: string, action: string) => boolean);
  periodRow?: Record<string, unknown> | null;
  rpcError?: { message: string } | null;
}) {
  const calls = {
    permissions: [] as [string, unknown][],
    deg360Rpc: [] as [string, unknown][],
    tables: [] as string[],
  };
  const client = {
    auth: {
      getClaims: async () =>
        signedIn ? { data: { claims: { sub: USER_ID } }, error: null } : { data: null, error: null },
    },
    schema: (name: string) => {
      if (name === "ortak") {
        return {
          rpc: async (fn: string, args: { p_resource: string; p_action: string }) => {
            calls.permissions.push([fn, args]);
            const ok = typeof permitted === "function" ? permitted(args.p_resource, args.p_action) : permitted;
            return { data: ok, error: null };
          },
          from: (table: string) => {
            if (table !== "user_roles") throw new Error(`Unexpected ortak table: ${table}`);
            return {
              select: () => ({
                eq: async () => ({
                  data: [{ expires_at: null, roles: { key: "program_ekibi", app_id: "degerlendirme" } }],
                  error: null,
                }),
              }),
            };
          },
        };
      }
      return {
        rpc: async (fn: string, args: unknown) => {
          calls.deg360Rpc.push([fn, args]);
          if (fn === "get_period_comments_v3") return { data: [], error: null };
          return { data: null, error: rpcError };
        },
        from: (table: string) => {
          calls.tables.push(table);
          const chain = {
            select: () => chain,
            eq: () => chain,
            is: () => chain,
            in: () => chain,
            maybeSingle: async () => ({ data: table === "periods" ? periodRow : null, error: null }),
            then: (resolve: (value: { data: unknown; error: null }) => unknown) =>
              resolve({ data: [], error: null }),
          };
          return chain;
        },
      };
    },
  } as unknown as ServerClient;
  return { client, calls };
}

describe("getResultsPageData access denial log (US 3.2.3 AC2, AC3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("calls deg360.log_access_denied for a user without participant_results:read and reads no data", async () => {
    const { client, calls } = fakeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);

    expect(await getResultsPageData(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(calls.permissions).toEqual([
      ["has_permission", { p_app: "degerlendirme", p_resource: "participant_results", p_action: "read" }],
    ]);
    expect(calls.deg360Rpc).toEqual([
      ["log_access_denied", { p_resource: "results_page", p_detail: { reason: "forbidden", period_id: PERIOD_ID } }],
    ]);
    expect(calls.tables).toEqual([]);
  });

  it("logs a denied request with an invalid id without the id", async () => {
    const { client, calls } = fakeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);

    expect(await getResultsPageData("../baska-donem")).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(calls.deg360Rpc).toEqual([
      ["log_access_denied", { p_resource: "results_page", p_detail: { reason: "forbidden" } }],
    ]);
  });

  it("does not call log_access_denied for an allowed user", async () => {
    const { client, calls } = fakeClient({ permitted: true });
    mocks.createClient.mockResolvedValue(client);

    expect(await getResultsPageData(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(calls.tables).toEqual(["periods"]);
    expect(calls.deg360Rpc).toEqual([]);
  });

  it("does not call log_access_denied for a signed-out request", async () => {
    const { client, calls } = fakeClient({ signedIn: false, permitted: false });
    mocks.createClient.mockResolvedValue(client);

    expect(await getResultsPageData(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.notSignedIn });
    expect(calls.permissions).toEqual([]);
    expect(calls.deg360Rpc).toEqual([]);
  });

  it("keeps the denial when writing the log fails, and logs the error to the server", async () => {
    const { client, calls } = fakeClient({ permitted: false, rpcError: { message: "audit down" } });
    mocks.createClient.mockResolvedValue(client);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getResultsPageData(PERIOD_ID)).toEqual({ ok: false, message: RESULT_MESSAGES.forbidden });
    expect(calls.deg360Rpc).toHaveLength(1);
    expect(consoleError).toHaveBeenCalledWith("[access-denied]", expect.any(Error));
    consoleError.mockRestore();
  });

  it("checks write and approve visibility with checkPermission without logging denials", async () => {
    const { client, calls } = fakeClient({
      permitted: (resource, action) => resource === "participant_results" && action === "read",
      periodRow: {
        id: PERIOD_ID,
        title: "Sprint 1",
        status: "closed",
        result_status: "pending",
        approved_by: null,
        approved_at: null,
        published_at: null,
        results_updated_at: null,
      },
    });
    mocks.createClient.mockResolvedValue(client);

    const result = await getResultsPageData(PERIOD_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unexpected");
    expect(result.data.canCompute).toBe(false);
    expect(result.data.canApprove).toBe(false);
    // No responses.read permission: get_period_comments would throw, so it is not called.
    expect(calls.deg360Rpc).toEqual([]);
  });

  it("reads comments only with the responses read permission", async () => {
    const { client, calls } = fakeClient({
      permitted: (resource, action) =>
        (resource === "participant_results" || resource === "responses") && action === "read",
      periodRow: {
        id: PERIOD_ID,
        title: "Sprint 1",
        status: "closed",
        result_status: "pending",
        approved_by: null,
        approved_at: null,
        published_at: null,
        results_updated_at: null,
      },
    });
    mocks.createClient.mockResolvedValue(client);

    const result = await getResultsPageData(PERIOD_ID);
    expect(result.ok).toBe(true);
    expect(calls.deg360Rpc).toEqual([["get_period_comments_v3", { p_period_id: PERIOD_ID }]]);
  });
});
