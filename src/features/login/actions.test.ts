import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requireRole: mocks.requireRole,
}));

import { AUTH_MESSAGES, ROLES } from "@/lib/auth/roles";

import { verifySignedInRoleAction } from "./actions";

describe("verifySignedInRoleAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns ok with role when user has a single active 360 role", async () => {
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: "u-1", role: "katilimci" },
      supabase: {},
    });

    const result = await verifySignedInRoleAction();

    expect(mocks.requireRole).toHaveBeenCalledWith(ROLES, {
      audit: { resource: "login" },
    });
    expect(result).toEqual({ ok: true, data: { role: "katilimci" } });
  });

  it("returns AUTH_MESSAGES.noRole when user has no role or multiple roles", async () => {
    mocks.requireRole.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.noRole,
    });

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
  });

  it("returns AUTH_MESSAGES.notSignedIn when session is missing", async () => {
    mocks.requireRole.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.notSignedIn,
    });

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
  });

  it("returns AUTH_MESSAGES.signInFailed when role lookup throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.requireRole.mockRejectedValue(new Error("DB unavailable"));

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.signInFailed });
    errorSpy.mockRestore();
  });
});
