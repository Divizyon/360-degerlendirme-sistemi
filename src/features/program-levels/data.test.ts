import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  connection: vi.fn<() => Promise<void>>(),
  requireRole: vi.fn<
    (allowed: readonly string[], options?: { supabase?: ServerClient; audit?: unknown }) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
}));

vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/auth/guard", () => ({ requireRole: mocks.requireRole }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getProgramLevelsPageData } from "./data";
import { PROGRAM_LEVEL_EDITOR_ROLES } from "./rules";

const USER_ID = "00000000-0000-4000-8000-000000000001";

function fakeClient() {
  const queries: { schema: string; table: string }[] = [];

  const client = {
    schema: (schema: string) => ({
      from: (table: string) => ({
        select: () => {
          queries.push({ schema, table });
          const result = Promise.resolve({ data: [], error: null });
          return Object.assign(result, {
            is: async () => ({ data: [], error: null }),
          });
        },
      }),
    }),
  } as unknown as ServerClient;

  return { client, queries };
}

describe("getProgramLevelsPageData authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it.each(["direktor", "program_ekibi"] as const satisfies readonly Role[])(
    "allows %s role via PROGRAM_LEVEL_EDITOR_ROLES and loads page data",
    async (role) => {
      const { client, queries } = fakeClient();
      mocks.createClient.mockResolvedValue(client);
      mocks.requireRole.mockImplementation(async (allowed, options) =>
        allowed.includes(role)
          ? { ok: true, user: { id: USER_ID, role }, supabase: options?.supabase ?? client }
          : { ok: false, message: AUTH_MESSAGES.forbidden },
      );

      const result = await getProgramLevelsPageData();

      expect(result).toEqual({ ok: true, data: { periods: [] } });
      expect(mocks.requireRole).toHaveBeenCalledWith(PROGRAM_LEVEL_EDITOR_ROLES, {
        supabase: client,
        audit: { resource: "program_levels_page" },
      });
      expect(queries).toEqual([
        { schema: "deg360", table: "periods" },
        { schema: "deg360", table: "score_levels" },
        { schema: "deg360", table: "program_levels" },
        { schema: "ortak", table: "sprints" },
        { schema: "ortak", table: "squads" },
      ]);
    },
  );

  it.each(["katilimci", "mentor"] as const satisfies readonly Role[])(
    "rejects %s role without querying database",
    async (role) => {
      const { client, queries } = fakeClient();
      mocks.createClient.mockResolvedValue(client);
      mocks.requireRole.mockImplementation(async (allowed, options) =>
        allowed.includes(role)
          ? { ok: true, user: { id: USER_ID, role }, supabase: options?.supabase ?? client }
          : { ok: false, message: AUTH_MESSAGES.forbidden },
      );

      const result = await getProgramLevelsPageData();

      expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
      expect(mocks.requireRole).toHaveBeenCalledWith(PROGRAM_LEVEL_EDITOR_ROLES, {
        supabase: client,
        audit: { resource: "program_levels_page" },
      });
      expect(queries).toEqual([]);
    },
  );
});
