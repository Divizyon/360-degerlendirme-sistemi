import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<
    (allowed: readonly string[], options?: { supabase?: ServerClient; audit?: unknown }) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requireRole: mocks.requireRole,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { deleteProgramLevelAction, saveProgramLevelAction } from "./actions";
import { PROGRAM_LEVEL_EDITOR_ROLES, PROGRAM_LEVEL_MESSAGES } from "./rules";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const LEVEL_ID = "00000000-0000-4000-8000-000000000201";

function fakeClient(
  dbError: { code?: string; message: string } | null = null,
  deletedRows: { id: string }[] = [{ id: "pl-1" }],
) {
  const ops: { table: string; op: string; payload?: unknown; options?: unknown; filter?: [string, unknown]; select?: string }[] = [];

  const client = {
    schema: () => ({
      from: (table: string) => ({
        upsert: async (payload: unknown, options: unknown) => {
          ops.push({ table, op: "upsert", payload, options });
          return { data: null, error: dbError };
        },
        delete: () => ({
          eq: (col: string, val: unknown) => ({
            select: async (columns: string) => {
              ops.push({ table, op: "delete", filter: [col, val], select: columns });
              return { data: dbError ? null : deletedRows, error: dbError };
            },
          }),
        }),
      }),
    }),
  } as unknown as ServerClient;

  return { client, ops };
}

describe("program-levels Server Actions Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gates saveProgramLevelAction with PROGRAM_LEVEL_EDITOR_ROLES and rejects unauthorized roles", async () => {
    const { client, ops } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID });

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requireRole).toHaveBeenCalledWith(PROGRAM_LEVEL_EDITOR_ROLES, {
      supabase: client,
      audit: { resource: "save_program_level", periodId: PERIOD_ID },
    });
    expect(ops).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("upserts { period_id, level_id } with onConflict period_id without sending entered_by and revalidates", async () => {
    const { client, ops } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "direktor" },
      supabase: client,
    });

    const result = await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID });

    expect(result).toEqual({ ok: true, data: { periodId: PERIOD_ID, levelId: LEVEL_ID } });
    expect(ops).toEqual([
      {
        table: "program_levels",
        op: "upsert",
        payload: { period_id: PERIOD_ID, level_id: LEVEL_ID },
        options: { onConflict: "period_id" },
      },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/program-seviyesi");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sonuclar/ekipler");
  });

  it("maps published (55000) and wrong-list (23514) Supabase errors to Turkish messages", async () => {
    const published = fakeClient({ code: "55000", message: "published" });
    mocks.createClient.mockResolvedValue(published.client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "direktor" },
      supabase: published.client,
    });
    expect(await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID })).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.publishedLocked,
    });

    const wrongList = fakeClient({ code: "23514", message: "wrong list" });
    mocks.createClient.mockResolvedValue(wrongList.client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "direktor" },
      supabase: wrongList.client,
    });
    expect(await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID })).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.invalidLevelForPeriod,
    });
  });

  it("deletes program_levels row by period_id and revalidates", async () => {
    const { client, ops } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "direktor" },
      supabase: client,
    });

    const result = await deleteProgramLevelAction({ periodId: PERIOD_ID });

    expect(result).toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(ops).toEqual([
      {
        table: "program_levels",
        op: "delete",
        filter: ["period_id", PERIOD_ID],
        select: "id",
      },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/program-seviyesi");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/sonuclar/ekipler");
  });

  it("returns deleteNotFoundOrForbidden and does not revalidate when delete affects 0 rows", async () => {
    const { client, ops } = fakeClient(null, []);
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "direktor" },
      supabase: client,
    });

    const result = await deleteProgramLevelAction({ periodId: PERIOD_ID });

    expect(result).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.deleteNotFoundOrForbidden,
    });
    expect(ops).toHaveLength(1);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["direktor", "program_ekibi"] as const satisfies readonly Role[])(
    "allows %s role in saveProgramLevelAction and deleteProgramLevelAction",
    async (role) => {
      const { client, ops } = fakeClient();
      mocks.createClient.mockResolvedValue(client);
      mocks.requireRole.mockImplementation(async (allowed, options) =>
        allowed.includes(role)
          ? { ok: true, user: { id: USER_ID, role }, supabase: options?.supabase ?? client }
          : { ok: false, message: AUTH_MESSAGES.forbidden },
      );

      const saveResult = await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID });
      expect(saveResult).toEqual({ ok: true, data: { periodId: PERIOD_ID, levelId: LEVEL_ID } });

      const deleteResult = await deleteProgramLevelAction({ periodId: PERIOD_ID });
      expect(deleteResult).toEqual({ ok: true, data: { periodId: PERIOD_ID } });

      expect(ops).toHaveLength(2);
      expect(mocks.revalidatePath).toHaveBeenCalledTimes(4);
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/program-seviyesi");
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/sonuclar/ekipler");
    },
  );

  it.each(["katilimci", "mentor"] as const satisfies readonly Role[])(
    "rejects %s role in saveProgramLevelAction and deleteProgramLevelAction without touching DB",
    async (role) => {
      const { client, ops } = fakeClient();
      mocks.createClient.mockResolvedValue(client);
      mocks.requireRole.mockImplementation(async (allowed, options) =>
        allowed.includes(role)
          ? { ok: true, user: { id: USER_ID, role }, supabase: options?.supabase ?? client }
          : { ok: false, message: AUTH_MESSAGES.forbidden },
      );

      expect(await saveProgramLevelAction({ periodId: PERIOD_ID, levelId: LEVEL_ID })).toEqual({
        ok: false,
        message: AUTH_MESSAGES.forbidden,
      });
      expect(await deleteProgramLevelAction({ periodId: PERIOD_ID })).toEqual({
        ok: false,
        message: AUTH_MESSAGES.forbidden,
      });

      expect(ops).toEqual([]);
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    },
  );
});
