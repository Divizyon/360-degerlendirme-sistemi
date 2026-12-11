import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/auth/guard", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { verifySignedInRoleAction } from "./actions";

describe("verifySignedInRoleAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({ fake: true });
  });

  it("returns ok with role when user has a single active 360 role", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      status: "ok",
      user: { id: "u-1", role: "katilimci" },
    });

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: true, data: { role: "katilimci" } });
  });

  it("returns AUTH_MESSAGES.noRole when user has no role or multiple roles", async () => {
    mocks.getCurrentUser.mockResolvedValue({ status: "no-role", id: "u-2" });

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
  });

  it("returns AUTH_MESSAGES.notSignedIn when session is missing", async () => {
    mocks.getCurrentUser.mockResolvedValue({ status: "signed-out" });

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
  });

  it("returns AUTH_MESSAGES.signInFailed when role lookup throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCurrentUser.mockRejectedValue(new Error("DB unavailable"));

    const result = await verifySignedInRoleAction();

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.signInFailed });
    errorSpy.mockRestore();
  });
});
