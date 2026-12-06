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

import { createPeriodAction } from "./actions";
import { getPeriodFormOptions } from "./period-form-options";
import { getPeriodList } from "./period-list-data";

const USER_ID = "00000000-0000-4000-8000-000000000001";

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
