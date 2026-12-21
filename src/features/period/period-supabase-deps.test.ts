import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn<
    (
      resource: string,
      action: "create" | "read" | "update" | "delete",
      options?: { supabase?: ServerClient },
    ) => Promise<AuthResult>
  >(),
  requireRole: vi.fn<
    (
      allowedRoles: readonly Role[],
      options?: { supabase?: ServerClient },
    ) => Promise<AuthResult>
  >(),
  checkPermission: vi.fn<
    (
      resource: string,
      action: "create" | "read" | "update" | "delete",
      options?: { supabase?: ServerClient },
    ) => Promise<boolean>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requirePermission: mocks.requirePermission,
  requireRole: mocks.requireRole,
  checkPermission: mocks.checkPermission,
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
  extendPeriodAction,
  generatePeriodAssignmentsAction,
  startPeriodAction,
  updatePeriodAction,
} from "./actions";
import { RATER_TYPES } from "@/lib/rater-types";
import { EXTEND_PERIOD_MESSAGES } from "./extend-period";
import { getPeriodForEdit } from "./period-edit-data";
import { getPeriodFormOptions } from "./period-form-options";
import { getPeriodList, iterationOrSprintlessFilter } from "./period-list-data";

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
    // Fixed clock: the extension rule refuses a new end that is not after now.
    // Wednesday 09.12.2026 12:00 Turkey time, before the period ends used below.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T09:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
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

  it.each([true, false])(
    "getPeriodList shows Uzat and Kapat (%s) with checkPermission, so a hidden button is not logged",
    async (allowed) => {
      // Every query answers an empty list.
      const chain: object = new Proxy(
        {},
        {
          get: (_target, key) =>
            key === "then"
              ? (resolve: (value: unknown) => void) => resolve({ data: [], error: null })
              : () => chain,
        },
      );
      const fakeSupabase = { schema: () => chain } as unknown as ServerClient;
      mocks.createClient.mockResolvedValue(fakeSupabase);
      mocks.requirePermission.mockResolvedValue({
        ok: true,
        user: { id: "u1", role: "program_ekibi" },
        supabase: fakeSupabase,
      });
      mocks.checkPermission.mockResolvedValue(allowed);

      const result = await getPeriodList({});

      expect(result.ok).toBe(true);
      expect(result.ok && result.data.canUpdatePeriods).toBe(allowed);
      expect(result.ok && result.data.canClosePeriods).toBe(allowed);
      expect(mocks.checkPermission).toHaveBeenCalledExactlyOnceWith("periods", "update", {
        supabase: fakeSupabase,
      });
      // The page gate stays requirePermission (periods:read); periods:update is never a logged gate here.
      expect(mocks.requirePermission.mock.calls.map((call) => call.slice(0, 2))).toEqual([["periods", "read"]]);
    },
  );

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

  it("createPeriodAction inserts with created_by from authorize (the database numbers the round) and revalidates /donemler", async () => {
    const rpcCalls: [string, unknown][] = [];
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
        rpc: async (fn: string, args: unknown) => {
          rpcCalls.push([fn, args]);
          return { data: 2, error: null };
        },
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
    // A system period has no open-period check any more (several evaluations per sprint).
    expect(schemas).toEqual(["deg360"]);
    expect(tables).toEqual(["periods"]);
    expect(openPeriodEq).toEqual([]);
    expect(rpcCalls).toEqual([]);
    expect(insertedRows).toStrictEqual([
      {
        source: "system",
        sprint_id: 12,
        team_id: 34,
        title: null,
        starts_at: "2099-12-07T06:00:00.000Z",
        ends_at: "2099-12-10T20:59:00.000Z",
        assignment_rater_types: [...RATER_TYPES],
        peer_count: 4,
        created_by: USER_ID,
      },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("updatePeriodAction reads the period's sprint and squad, sends update payload, and enforces eq(status, 'draft')", async () => {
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
      // The period stays in sprint 12, squad 34: it keeps its round.
      maybeSingle: async () => ({ data: { sprint_id: 12, team_id: 34 }, error: null }),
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
    expect(openPeriodEq).toEqual([["id", PERIOD_ID]]);
    expect(openPeriodNeq).toEqual([]);
    expect(updatePayloads).toStrictEqual([
      {
        sprint_id: 12,
        team_id: 34,
        starts_at: "2099-12-07T06:00:00.000Z",
        ends_at: "2099-12-10T20:59:00.000Z",
        assignment_rater_types: [...RATER_TYPES],
        peer_count: 4,
      },
    ]);
    expect(updateEq).toEqual([
      ["id", PERIOD_ID],
      ["source", "system"],
      ["status", "draft"],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/atamalar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/duzenle`);
  });

  // US 1.1.3 AC4 (PR #209 review): only a draft whose results are not published is deleted.
  it("deletePeriodAction deletes only a draft, never a published period", async () => {
    const schemas: string[] = [];
    const tables: string[] = [];
    const deleteEq: [string, unknown][] = [];
    const deleteNeq: [string, unknown][] = [];

    const deleteChain = {
      eq: (col: string, val: unknown) => {
        deleteEq.push([col, val]);
        return deleteChain;
      },
      neq: (col: string, val: unknown) => {
        deleteNeq.push([col, val]);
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
    expect(deleteNeq).toEqual([["result_status", "published"]]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
  });

  it("reuses the same lazily-created Supabase client for permission check and queries", async () => {
    const schema = vi.fn(() => ({
      from: () => ({
        select: () => ({
          order: async () => ({ data: [], error: null }),
          eq: () => ({
            is: async () => ({ data: [], error: null }),
          }),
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
    expect(schema).toHaveBeenCalledTimes(3);
  });

  it("generatePeriodAssignmentsAction excludes expired/inactive program_ekibi users and calls insert_assignments", async () => {
    const rpcCalls: { fn: string; args: unknown }[] = [];
    const schema = vi.fn((schemaName: string) => ({
      from: (table: string) => {
        if (schemaName === "deg360" && table === "periods") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: PERIOD_ID,
                    source: "system",
                    status: "draft",
                    team_id: 34,
                    peer_count: 4,
                    assignment_rater_types: ["self", "program_team", "member_to_program_team"],
                    starts_at: "2026-12-01T06:00:00+00:00",
                    started_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (schemaName === "ortak" && table === "squad_members") {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({
                  data: [
                    { user_id: "member-1", member_role: "uye", joined_on: "2026-09-01", left_on: null },
                    // Left before the opening day (2026-12-01): gets no assignment.
                    { user_id: "member-left", member_role: "uye", joined_on: "2026-09-01", left_on: "2026-11-30" },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (schemaName === "ortak" && table === "user_roles") {
          return {
            select: async () => ({
              data: [
                {
                  user_id: "pt-active",
                  expires_at: null,
                  roles: { key: "program_ekibi", app_id: "degerlendirme" },
                },
                {
                  user_id: "pt-expired",
                  expires_at: "2026-12-01T00:00:00.000Z",
                  roles: { key: "program_ekibi", app_id: "degerlendirme" },
                },
                {
                  user_id: "pt-inactive",
                  expires_at: null,
                  roles: { key: "program_ekibi", app_id: "degerlendirme" },
                },
              ],
              error: null,
            }),
          };
        }
        if (schemaName === "ortak" && table === "users") {
          return {
            select: () => ({
              in: () => ({
                eq: async () => ({
                  data: [{ id: "pt-active" }],
                  error: null,
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected query: ${schemaName}.${table}`);
      },
      rpc: async (fn: string, args: unknown) => {
        rpcCalls.push({ fn, args });
        const rows = (args as { p_rows: unknown[] }).p_rows;
        return { data: rows.length, error: null };
      },
    }));

    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await generatePeriodAssignmentsAction(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { created: 3 } });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0]?.fn).toBe("insert_assignments");
    const rows = (rpcCalls[0]?.args as { p_rows: { rater_id: string; ratee_id: string; rater_type: string }[] }).p_rows;
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rater_id: "member-1", ratee_id: "member-1", rater_type: "self" }),
        expect.objectContaining({ rater_id: "pt-active", ratee_id: "member-1", rater_type: "program_team" }),
        expect.objectContaining({ rater_id: "member-1", ratee_id: "pt-active", rater_type: "member_to_program_team" }),
      ]),
    );
    expect(rows.some((row) => row.rater_id === "member-left" || row.ratee_id === "member-left")).toBe(false);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/atamalar`);
  });

  it("getPeriodFormOptions selects starts_on and ends_on for sprints and maps endsOn", async () => {
    const sprintSelects: string[] = [];
    const schema = vi.fn(() => ({
      from: (table: string) => ({
        select: (cols: string) => {
          if (table === "sprints") sprintSelects.push(cols);
          if (table === "squad_members") {
            return {
              eq: () => ({
                is: async () => ({ data: [{ squad_id: 10 }], error: null }),
              }),
            };
          }
          return {
            order: async () => ({
              data:
                table === "sprints"
                  ? [
                      {
                        id: 1,
                        name: "Sprint 1",
                        starts_on: "2026-12-01",
                        ends_on: "2026-12-14",
                      },
                      {
                        id: 2,
                        name: "Sprint taslak",
                        starts_on: null,
                        ends_on: null,
                      },
                    ]
                  : [{ id: 10, name: "Ekip A" }],
              error: null,
            }),
          };
        },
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

    expect(sprintSelects).toEqual(["id, name, starts_on, ends_on"]);
    expect(result).toEqual({
      ok: true,
      data: {
        sprints: [
          { id: "1", name: "Sprint 1", endsOn: "2026-12-14" },
          { id: "2", name: "Sprint taslak", endsOn: null },
        ],
        teams: [{ id: "10", name: "Ekip A", memberCount: 1 }],
      },
    });
  });

  it("startPeriodAction checks periods:update with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const result = await startPeriodAction(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("startPeriodAction enforces eq(status, 'draft'), filters assignments by removed_at is null, writes period_started notifications, and revalidates paths", async () => {
    const raterOne = "00000000-0000-4000-8000-000000000301";
    const raterTwo = "00000000-0000-4000-8000-000000000302";

    const updatePayloads: unknown[] = [];
    const updateEq: [string, unknown][] = [];
    const assignmentsIs: [string, unknown][] = [];
    const notificationsSelectEq: [string, unknown][] = [];
    const insertedNotifications: unknown[] = [];

    const schema = vi.fn((schemaName: string) => {
      expect(schemaName).toBe("deg360");
      return {
        from: (table: string) => {
          if (table === "periods") {
            return {
              select: () => ({
                eq: (col: string, val: unknown) => {
                  expect([col, val]).toEqual(["id", PERIOD_ID]);
                  return {
                    maybeSingle: async () => ({
                      data: { id: PERIOD_ID, source: "system", status: "draft" },
                      error: null,
                    }),
                  };
                },
              }),
              update: (changes: unknown) => {
                updatePayloads.push(changes);
                const chain = {
                  eq: (col: string, val: unknown) => {
                    updateEq.push([col, val]);
                    return chain;
                  },
                  select: () => ({
                    maybeSingle: async () => ({
                      data: { id: PERIOD_ID },
                      error: null,
                    }),
                  }),
                };
                return chain;
              },
            };
          }

          if (table === "period_questions") {
            return {
              select: () => ({
                eq: (col: string, val: unknown) => {
                  expect([col, val]).toEqual(["period_id", PERIOD_ID]);
                  return {
                    order: async () => ({
                      data: [
                        {
                          id: "00000000-0000-4000-8000-000000000401",
                          position: 1,
                          question_type: "open_ended",
                          rater_types: ["self"],
                          question_options: [],
                        },
                      ],
                      error: null,
                    }),
                  };
                },
              }),
            };
          }

          if (table === "assignments") {
            return {
              select: (columns: string, opts?: { count?: string; head?: boolean }) => ({
                eq: (col: string, val: unknown) => {
                  expect([col, val]).toEqual(["period_id", PERIOD_ID]);
                  return {
                    is: async (isCol: string, isVal: unknown) => {
                      assignmentsIs.push([isCol, isVal]);
                      if (opts?.head) {
                        return { count: 3, error: null };
                      }
                      expect(columns).toBe("rater_id");
                      return {
                        data: [
                          { rater_id: raterOne },
                          { rater_id: raterTwo },
                          { rater_id: raterOne },
                          { rater_id: null },
                        ],
                        error: null,
                      };
                    },
                  };
                },
              }),
            };
          }

          if (table === "notifications") {
            return {
              select: () => {
                const chain = {
                  eq: (col: string, val: unknown) => {
                    notificationsSelectEq.push([col, val]);
                    if (notificationsSelectEq.length === 2) {
                      return Promise.resolve({
                        data: [{ user_id: raterTwo }],
                        error: null,
                      });
                    }
                    return chain;
                  },
                };
                return chain;
              },
              insert: async (rows: unknown) => {
                insertedNotifications.push(rows);
                return { error: null };
              },
            };
          }

          throw new Error(`Unexpected table: ${table}`);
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

    const result = await startPeriodAction(PERIOD_ID);

    expect(result).toEqual({
      ok: true,
      data: { notified: 1, notifyFailed: false },
    });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(updatePayloads).toStrictEqual([{ status: "active" }]);
    expect(updateEq).toEqual([
      ["id", PERIOD_ID],
      ["status", "draft"],
    ]);
    expect(assignmentsIs).toEqual([
      ["removed_at", null],
      ["removed_at", null],
    ]);
    expect(notificationsSelectEq).toEqual([
      ["period_id", PERIOD_ID],
      ["kind", "period_started"],
    ]);
    expect(insertedNotifications).toStrictEqual([
      [{ user_id: raterOne, period_id: PERIOD_ID, kind: "period_started" }],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      `/donemler/${PERIOD_ID}/sorular`,
    );
  });

  it("extendPeriodAction checks periods:update with the server client and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const result = await extendPeriodAction(PERIOD_ID, {
      endsAt: "2099-12-15T18:00",
    });

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(schema).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("extendPeriodAction enforces active status and old ends_at on update, writes extend audit log, notifies incomplete raters, and revalidates paths", async () => {
    const oldEndsAt = "2026-12-11T15:00:00.000Z"; // Friday 18:00 Istanbul
    const newEndsAtLocal = "2026-12-15T18:00"; // Tuesday 18:00 Istanbul (+2 business days)
    const newEndsAtIso = "2026-12-15T15:00:00.000Z";
    const raterOne = "00000000-0000-4000-8000-000000000301";
    const raterTwo = "00000000-0000-4000-8000-000000000302";

    const updatePayloads: unknown[] = [];
    const updateEq: [string, unknown][] = [];
    const auditInserts: unknown[] = [];
    const assignmentsEq: [string, unknown][] = [];
    const assignmentsIs: [string, unknown][] = [];
    const assignmentsIn: [string, unknown][] = [];
    const notificationInserts: unknown[] = [];

    const schema = vi.fn((schemaName: string) => {
      expect(schemaName).toBe("deg360");
      return {
        from: (table: string) => {
          if (table === "periods") {
            return {
              select: (cols: string) => {
                expect(cols).toBe("id, status, ends_at, original_ends_at");
                return {
                  eq: (col: string, val: unknown) => {
                    expect([col, val]).toEqual(["id", PERIOD_ID]);
                    return {
                      maybeSingle: async () => ({
                        data: {
                          id: PERIOD_ID,
                          status: "active",
                          ends_at: oldEndsAt,
                          original_ends_at: oldEndsAt,
                        },
                        error: null,
                      }),
                    };
                  },
                };
              },
              update: (changes: unknown) => {
                updatePayloads.push(changes);
                const chain = {
                  eq: (col: string, val: unknown) => {
                    updateEq.push([col, val]);
                    return chain;
                  },
                  select: () => ({
                    maybeSingle: async () => ({
                      data: { id: PERIOD_ID },
                      error: null,
                    }),
                  }),
                };
                return chain;
              },
            };
          }

          if (table === "audit_log") {
            return {
              insert: async (row: unknown) => {
                auditInserts.push(row);
                return { error: null };
              },
            };
          }

          if (table === "assignments") {
            return {
              select: (cols: string) => {
                expect(cols).toBe("rater_id");
                const chain = {
                  eq: (col: string, val: unknown) => {
                    assignmentsEq.push([col, val]);
                    return chain;
                  },
                  is: (col: string, val: unknown) => {
                    assignmentsIs.push([col, val]);
                    return chain;
                  },
                  in: async (col: string, val: unknown) => {
                    assignmentsIn.push([col, val]);
                    return {
                      data: [
                        { rater_id: raterOne },
                        { rater_id: raterTwo },
                        { rater_id: raterOne },
                        { rater_id: null },
                      ],
                      error: null,
                    };
                  },
                };
                return chain;
              },
            };
          }

          if (table === "notifications") {
            return {
              insert: async (rows: unknown) => {
                notificationInserts.push(rows);
                return { error: null };
              },
            };
          }

          throw new Error(`Unexpected table: ${table}`);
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

    const result = await extendPeriodAction(PERIOD_ID, {
      endsAt: newEndsAtLocal,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        id: PERIOD_ID,
        endsAt: newEndsAtIso,
        notifiedCount: 2,
        warning: null,
      },
    });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.requirePermission).toHaveBeenCalledWith("periods", "update", {
      supabase: fakeSupabase,
    });
    expect(updatePayloads).toStrictEqual([{ ends_at: newEndsAtIso }]);
    expect(updateEq).toEqual([
      ["id", PERIOD_ID],
      ["status", "active"],
      ["ends_at", oldEndsAt],
    ]);
    expect(auditInserts).toStrictEqual([
      {
        period_id: PERIOD_ID,
        entity: "periods",
        entity_id: PERIOD_ID,
        action: "extend",
        old_value: { ends_at: oldEndsAt },
        new_value: { ends_at: newEndsAtIso },
        actor_id: USER_ID,
      },
    ]);
    expect(assignmentsEq).toEqual([["period_id", PERIOD_ID]]);
    expect(assignmentsIs).toEqual([["removed_at", null]]);
    expect(assignmentsIn).toEqual([["status", ["pending", "draft"]]]);
    expect(notificationInserts).toStrictEqual([
      [
        { user_id: raterOne, period_id: PERIOD_ID, kind: "period_extended" },
        { user_id: raterTwo, period_id: PERIOD_ID, kind: "period_extended" },
      ],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/degerlendirmelerim");
  });

  it("extendPeriodAction revalidates paths when the period changed concurrently, without audit or notifications", async () => {
    const oldEndsAt = "2026-12-11T15:00:00.000Z"; // Friday 18:00 Istanbul
    const tables: string[] = [];

    const schema = vi.fn(() => ({
      from: (table: string) => {
        tables.push(table);
        if (table !== "periods") throw new Error(`Unexpected table: ${table}`);
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: PERIOD_ID,
                  status: "active",
                  ends_at: oldEndsAt,
                  original_ends_at: oldEndsAt,
                },
                error: null,
              }),
            }),
          }),
          // Another admin extended or closed it first: the conditional update matches no row.
          update: () => {
            const chain = {
              eq: () => chain,
              select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
            };
            return chain;
          },
        };
      },
    }));

    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requirePermission.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: fakeSupabase,
    });

    const result = await extendPeriodAction(PERIOD_ID, { endsAt: "2026-12-15T18:00" });

    expect(result).toEqual({ ok: false, message: EXTEND_PERIOD_MESSAGES.changedConcurrently });
    expect(tables).toEqual(["periods", "periods"]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/donemler");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/degerlendirmelerim");
  });
});

describe("iterationOrSprintlessFilter (PR #209 review 4)", () => {
  it("keeps the iteration's periods and those without an iteration", () => {
    expect(iterationOrSprintlessFilter(7)).toBe("iteration_id.eq.7,iteration_id.is.null");
  });
});
