import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  createClient: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requireRole: mocks.requireRole,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { demoLoginAction } from "./actions";
import { DEMO_LOGIN_MESSAGES } from "./schemas";

// Made-up test values; the real ones live only in the deployment's env.
const MENTOR_EMAIL = "demo-mentor@example.com";
const PASSWORD = "not-a-real-password";

const client = {
  auth: {
    signInWithPassword: mocks.signInWithPassword,
    signOut: mocks.signOut,
  },
};

function enableDemoLogin() {
  vi.stubEnv("DEMO_LOGIN_ENABLED", "true");
  vi.stubEnv("DEMO_LOGIN_PASSWORD", PASSWORD);
  vi.stubEnv("DEMO_EMAIL_PROGRAM_EKIBI", "demo-program@example.com");
  vi.stubEnv("DEMO_EMAIL_DIREKTOR", "demo-direktor@example.com");
  vi.stubEnv("DEMO_EMAIL_MENTOR", MENTOR_EMAIL);
  vi.stubEnv("DEMO_EMAIL_KATILIMCI", "demo-katilimci@example.com");
}

describe("demoLoginAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue(client);
    mocks.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("feature switch", () => {
    it.each([undefined, "", "false", "1", "TRUE"])(
      "refuses when DEMO_LOGIN_ENABLED is %s",
      async (value) => {
        enableDemoLogin();
        vi.stubEnv("DEMO_LOGIN_ENABLED", value);

        const result = await demoLoginAction("mentor");

        expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.disabled });
        expect(mocks.createClient).not.toHaveBeenCalled();
        expect(mocks.signInWithPassword).not.toHaveBeenCalled();
      },
    );
  });

  describe("role validation", () => {
    it.each(["admin", "Mentor", "", undefined, null, 42, { role: "mentor" }])(
      "refuses role %j",
      async (role) => {
        enableDemoLogin();

        const result = await demoLoginAction(role);

        expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.invalidRole });
        expect(mocks.signInWithPassword).not.toHaveBeenCalled();
      },
    );
  });

  describe("missing account settings", () => {
    it.each([undefined, "", "   "])(
      "refuses when the role's email is %j",
      async (email) => {
        enableDemoLogin();
        vi.stubEnv("DEMO_EMAIL_MENTOR", email);

        const result = await demoLoginAction("mentor");

        expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.notConfigured });
        expect(mocks.signInWithPassword).not.toHaveBeenCalled();
      },
    );

    it("refuses when the shared password is missing", async () => {
      enableDemoLogin();
      vi.stubEnv("DEMO_LOGIN_PASSWORD", "");

      const result = await demoLoginAction("mentor");

      expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.notConfigured });
      expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    });

    it("only reads the chosen role's email", async () => {
      enableDemoLogin();
      vi.stubEnv("DEMO_EMAIL_KATILIMCI", "");
      mocks.requireRole.mockResolvedValue({
        ok: true,
        user: { id: "u-1", role: "mentor" },
        supabase: client,
      });

      const result = await demoLoginAction("mentor");

      expect(result).toEqual({ ok: true, data: { role: "mentor" } });
    });
  });

  it("signs in with the role's account and checks the role on the same client", async () => {
    enableDemoLogin();
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: "u-1", role: "mentor" },
      supabase: client,
    });

    const result = await demoLoginAction("mentor");

    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: MENTOR_EMAIL,
      password: PASSWORD,
    });
    expect(mocks.requireRole).toHaveBeenCalledWith(["mentor"], {
      supabase: client,
      audit: { resource: "demo-login" },
    });
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, data: { role: "mentor" } });
  });

  it("returns a message without technical details when sign-in fails", async () => {
    enableDemoLogin();
    mocks.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", message: "Invalid login credentials" },
    });

    const result = await demoLoginAction("mentor");

    expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.signInFailed });
    expect(mocks.requireRole).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
    // The email must not reach the server log.
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(MENTOR_EMAIL);
  });

  describe("role mismatch", () => {
    it.each([AUTH_MESSAGES.forbidden, AUTH_MESSAGES.noRole])(
      "closes only this session when requireRole denies (%s)",
      async (message) => {
        enableDemoLogin();
        mocks.requireRole.mockResolvedValue({ ok: false, message });

        const result = await demoLoginAction("direktor");

        expect(mocks.signOut).toHaveBeenCalledTimes(1);
        expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
        expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.roleMismatch });
      },
    );

    it("still returns the message when sign-out fails", async () => {
      enableDemoLogin();
      mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });
      mocks.signOut.mockRejectedValue(new Error("network down"));

      const result = await demoLoginAction("direktor");

      expect(result).toEqual({ ok: false, message: DEMO_LOGIN_MESSAGES.roleMismatch });
    });
  });

  it("closes the session and rethrows when the role check throws", async () => {
    enableDemoLogin();
    mocks.requireRole.mockRejectedValue(new Error("DB unavailable"));

    await expect(demoLoginAction("katilimci")).rejects.toThrow("DB unavailable");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
