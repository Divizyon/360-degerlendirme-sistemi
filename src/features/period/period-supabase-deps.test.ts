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
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requirePermission: mocks.requirePermission,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

import {
  createPeriodAction,
  deletePeriodAction,
  updatePeriodAction,
} from "./actions";
import { getPeriodForEdit } from "./period-edit-data";
import { getPeriodFormOptions } from "./period-form-options";
import { getPeriodList } from "./period-list-data";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

const validInput = {
  sprintId: "12",
  teamId: "34",
  startsAt: "2099-12-07T09:00",
  endsAt: "2099-12-10T23:59",
};

describe("period Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("createPeriodAction checks periods:create with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const result = await createPeriodAction({});

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "create", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("getPeriodFormOptions checks periods:create with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.notSignedIn,
    });

    const result = await getPeriodFormOptions();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
    expect(mocks.connection).toHaveBeenCalledTimes(1);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "create", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
  });

  it("getPeriodList checks periods:read with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.noRole,
    });

    const result = await getPeriodList({});

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
    expect(mocks.connection).toHaveBeenCalledTimes(1);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "read", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
  });

  it("updatePeriodAction checks periods:update with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const result = await updatePeriodAction(PERIOD_ID, validInput);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("deletePeriodAction checks periods:delete with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const result = await deletePeriodAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "delete", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("getPeriodForEdit calls connection(), checks periods:update, and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.notSignedIn,
    });

    const result = await getPeriodForEdit(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
    expect(mocks.connection).toHaveBeenCalledTimes(1);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
  });

  it("createPeriodAction inserts with created_by from authorize and revalidates /donemler", async () => {
    const schemas: string[] = [];
    const tables: string[] = [];
    const openPeriodEq: [string, unknown][] = [];
    const insertedRows: unknown[] = [];

    const selectChain = {
      eq: (col: string, val: unknown) => {
        openPeriodEq.push([col, val]);
        return selectChain;
      },
      in: () => selectChain,
      limit: () => selectChain,
      maybeSingle: async () => ({ data: null, error: null }),
    };

    const schema = vi.fn((name: string) => {
      schemas.push(name);
      return {
        from: (table: string) => {
          tables.push(table);
          return {
            select: () => selectChain,
            insert: (row: unknown) => {
              insertedRows.push(row);
              return {
                select: () => ({
                  single: async () => ({ data: { id: PERIOD_ID }, error: null }),
                }),
              };
            },
          };
        },
      };
    });

    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await createPeriodAction(validInput);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(schemas).toEqual(["deg360", "deg360"]);
    expect(tables).toEqual(["periods", "periods"]);
    expect(openPeriodEq).toEqual([
      ["sprint_id", 12],
      ["team_id", 34],
    ]);
    expect(insertedRows).toStrictEqual([
      {
        sprint_id: 12,
        team_id: 34,
        starts_at: "2099-12-07T06:00:00.000Z",
        ends_at: "2099-12-10T20:59:00.000Z",
        created_by: USER_ID,
      },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("updatePeriodAction checks open period filters, sends update payload, and enforces eq(status, 'draft')", async () => {
    const schemas: string[] = [];
    const tables: string[] = [];
    const openPeriodEq: [string, unknown][] = [];
    const openPeriodNeq: [string, unknown][] = [];
    const updatePayloads: unknown[] = [];
    const updateEq: [string, unknown][] = [];

    const selectChain = {
      eq: (col: string, val: unknown) => {
        openPeriodEq.push([col, val]);
        return selectChain;
      },
      in: () => selectChain,
      neq: (col: string, val: unknown) => {
        openPeriodNeq.push([col, val]);
        return selectChain;
      },
      limit: () => selectChain,
      maybeSingle: async () => ({ data: null, error: null }),
    };

    const updateChain = {
      eq: (col: string, val: unknown) => {
        updateEq.push([col, val]);
        return updateChain;
      },
      select: () => ({
        maybeSingle: async () => ({ data: { id: PERIOD_ID }, error: null }),
      }),
    };

    const schema = vi.fn((name: string) => {
      schemas.push(name);
      return {
        from: (table: string) => {
          tables.push(table);
          return {
            select: () => selectChain,
            update: (changes: unknown) => {
              updatePayloads.push(changes);
              return updateChain;
            },
          };
        },
      };
    });

    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await updatePeriodAction(PERIOD_ID, validInput);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(schemas).toEqual(["deg360", "deg360"]);
    expect(tables).toEqual(["periods", "periods"]);
    expect(openPeriodEq).toEqual([
      ["sprint_id", 12],
      ["team_id", 34],
    ]);
    expect(openPeriodNeq).toEqual([["id", PERIOD_ID]]);
    expect(updatePayloads).toStrictEqual([
      {
        sprint_id: 12,
        team_id: 34,
        starts_at: "2099-12-07T06:00:00.000Z",
        ends_at: "2099-12-10T20:59:00.000Z",
      },
    ]);
    expect(updateEq).toEqual([
      ["id", PERIOD_ID],
      ["status", "draft"],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("deletePeriodAction filters delete by eq(id) and eq(status, 'draft')", async () => {
    const schemas: string[] = [];
    const tables: string[] = [];
    const deleteEq: [string, unknown][] = [];

    const deleteChain = {
      eq: (col: string, val: unknown) => {
        deleteEq.push([col, val]);
        return deleteChain;
      },
      select: async () => ({ data: [{ id: PERIOD_ID }], error: null }),
    };

    const schema = vi.fn((name: string) => {
      schemas.push(name);
      return {
        from: (table: string) => {
          tables.push(table);
          return {
            delete: () => deleteChain,
          };
        },
      };
    });

    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await deletePeriodAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(schemas).toEqual(["deg360"]);
    expect(tables).toEqual(["periods"]);
    expect(deleteEq).toEqual([
      ["id", PERIOD_ID],
      ["status", "draft"],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("reuses the same lazily-created Supabase client for permission check and queries", async () => {
    const schema = vi.fn(() => ({
      from: () => ({
        select: () => ({
          order: async () => ({ data: [], error: null }),
        }),
      }),
    }));
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await getPeriodFormOptions();

    expect(result).toEqual({ ok: true, data: { sprints: [], teams: [] } });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "create", {
      supabase: fakeSupabase,
    });
    expect(schema).toHaveBeenCalledTimes(2);
  });
});
