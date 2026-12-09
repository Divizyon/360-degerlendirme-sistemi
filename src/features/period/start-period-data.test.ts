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
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/server", () => ({ connection: mocks.connection }));

import { getStartPeriodInfo, START_INFO_MESSAGES } from "./start-period-data";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

type Call = [string, ...unknown[]];

/** Fake client: records the assignments count query and answers with `count` or `error`. */
function fakeClient(result: { count: number | null; error: { message: string } | null }) {
  const calls: Call[] = [];
  const tables: string[] = [];
  const schemas: string[] = [];
  const chain = {
    select: (...args: unknown[]) => (calls.push(["select", ...args]), chain),
    eq: (...args: unknown[]) => (calls.push(["eq", ...args]), chain),
    is: async (...args: unknown[]) => (calls.push(["is", ...args]), { data: null, ...result }),
  };
  const schema = vi.fn((name: string) => {
    schemas.push(name);
    return {
      from: (table: string) => {
        tables.push(table);
        return chain;
      },
    };
  });
  return { client: { schema } as unknown as ServerClient, schema, calls, tables, schemas };
}

function allow(client: ServerClient) {
  mocks.requirePermission.mockResolvedValue({ ok: true, user: { id: USER_ID, role: "program_ekibi" }, supabase: client });
}

describe("getStartPeriodInfo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("counts only active assignments of the period with a head count query", async () => {
    const { client, calls, tables, schemas } = fakeClient({ count: 7, error: null });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await getStartPeriodInfo(PERIOD_ID, "draft")).toEqual({
      ok: true,
      data: { canStart: true, activeAssignmentCount: 7 },
    });
    expect(mocks.connection).toHaveBeenCalled();
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", { supabase: client });
    expect(schemas).toEqual(["deg360"]);
    expect(tables).toEqual(["assignments"]);
    expect(calls).toEqual([
      ["select", "id", { count: "exact", head: true }],
      ["eq", "period_id", PERIOD_ID],
      ["is", "removed_at", null],
    ]);
  });

  it("treats a missing count as zero assignments", async () => {
    const { client } = fakeClient({ count: null, error: null });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await getStartPeriodInfo(PERIOD_ID, "draft")).toEqual({
      ok: true,
      data: { canStart: true, activeAssignmentCount: 0 },
    });
  });

  it.each([AUTH_MESSAGES.notSignedIn, AUTH_MESSAGES.noRole, AUTH_MESSAGES.forbidden])(
    "hides the button and reads nothing without periods:update (%s)",
    async (message) => {
      const { client, schema } = fakeClient({ count: 7, error: null });
      mocks.createClient.mockResolvedValue(client);
      mocks.requirePermission.mockResolvedValue({ ok: false, message });

      expect(await getStartPeriodInfo(PERIOD_ID, "draft")).toEqual({
        ok: true,
        data: { canStart: false, activeAssignmentCount: null },
      });
      expect(schema).not.toHaveBeenCalled();
    },
  );

  it.each(["active", "closed"] as const)("does not count assignments for a %s period", async (status) => {
    const { client, schema } = fakeClient({ count: 7, error: null });
    mocks.createClient.mockResolvedValue(client);
    allow(client);

    expect(await getStartPeriodInfo(PERIOD_ID, status)).toEqual({
      ok: true,
      data: { canStart: true, activeAssignmentCount: null },
    });
    expect(schema).not.toHaveBeenCalled();
  });

  it("logs a database error and returns a plain message", async () => {
    const { client } = fakeClient({ count: null, error: { message: "db down" } });
    mocks.createClient.mockResolvedValue(client);
    allow(client);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getStartPeriodInfo(PERIOD_ID, "draft")).toEqual({
      ok: false,
      message: START_INFO_MESSAGES.loadFailed,
    });
    expect(consoleError).toHaveBeenCalledWith("[getStartPeriodInfo]", expect.any(Error));
    consoleError.mockRestore();
  });

  it("returns a plain message when the permission check fails unexpectedly", async () => {
    const { client } = fakeClient({ count: 7, error: null });
    mocks.createClient.mockResolvedValue(client);
    mocks.requirePermission.mockRejectedValue(new Error("auth down"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getStartPeriodInfo(PERIOD_ID, "draft")).toEqual({
      ok: false,
      message: START_INFO_MESSAGES.loadFailed,
    });
    consoleError.mockRestore();
  });
});
