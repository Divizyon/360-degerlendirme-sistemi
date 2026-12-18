// Baseline inventory results Supabase/auth wiring (requirePermission).
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn<() => Promise<ServerClient>>(),
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getInventoryResultsPage } from "./data";
import { INVENTORY_RESULT_MESSAGES } from "./inventory-results";

const QUERY = { iterationId: null, squadId: null, participantId: null, tab: "baseline" as const };
const USER_ID = "00000000-0000-4000-8000-000000000001";

/** permitted: true/false for every permission, or the resources that are allowed. */
function fakeClient({ signedIn = true, permitted }: { signedIn?: boolean; permitted: boolean | string[] }) {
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
          rpc: async (fn: string, args: unknown) => {
            calls.permissions.push([fn, args]);
            const resource = (args as { p_resource: string }).p_resource;
            return { data: Array.isArray(permitted) ? permitted.includes(resource) : permitted, error: null };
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
          return { data: null, error: null };
        },
        from: (table: string) => {
          calls.tables.push(table);
          const chain = {
            select: () => chain,
            in: () => chain,
            not: () => chain,
            then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
          };
          return chain;
        },
      };
    },
  } as unknown as ServerClient;
  return { client, calls };
}

describe("getInventoryResultsPage access control", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("logs a single denial via requirePermission when participant_results:read is missing", async () => {
    const { client, calls } = fakeClient({ permitted: false });
    mocks.createClient.mockResolvedValue(client);

    expect(await getInventoryResultsPage(QUERY)).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.forbidden });
    expect(calls.permissions).toEqual([
      ["has_permission", { p_app: "degerlendirme", p_resource: "participant_results", p_action: "read" }],
    ]);
    expect(calls.deg360Rpc).toEqual([
      ["log_access_denied", { p_resource: "participant_results:read", p_detail: { reason: "forbidden" } }],
    ]);
    expect(calls.tables).toEqual([]);
  });

  it("refuses and logs Direktörlük, which reads results but not answers (AC8)", async () => {
    const { client, calls } = fakeClient({ permitted: ["participant_results"] });
    mocks.createClient.mockResolvedValue(client);

    expect(await getInventoryResultsPage(QUERY)).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.forbidden });
    expect(calls.deg360Rpc).toEqual([
      ["log_access_denied", { p_resource: "responses:read", p_detail: { reason: "forbidden" } }],
    ]);
    expect(calls.tables).toEqual([]);
  });

  it("does not log when allowed or signed out", async () => {
    const signedOut = fakeClient({ signedIn: false, permitted: false });
    mocks.createClient.mockResolvedValue(signedOut.client);
    expect(await getInventoryResultsPage(QUERY)).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.notLoggedIn });
    expect(signedOut.calls.permissions).toEqual([]);
    expect(signedOut.calls.deg360Rpc).toEqual([]);

    const allowed = fakeClient({ permitted: true });
    mocks.createClient.mockResolvedValue(allowed.client);
    const result = await getInventoryResultsPage(QUERY);
    expect(result.ok).toBe(true);
    expect(allowed.calls.tables).toEqual(["periods"]);
    expect(allowed.calls.deg360Rpc).toEqual([]);
  });
});
