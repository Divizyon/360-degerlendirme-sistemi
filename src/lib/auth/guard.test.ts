import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  checkPermission,
  getCurrentRole,
  getCurrentUser,
  requirePermission,
  requireRole,
  type ServerClient,
} from "./guard";

const USER_ID = "11111111-1111-1111-1111-111111111111";

type FakeOptions = {
  userId?: string | null;
  /** The error getClaims() returns (it returns errors instead of throwing). */
  claimsError?: Error;
  roles?: { expires_at: string | null; roles: { key: string; app_id: string } | null }[];
  rolesError?: string;
  permission?: boolean;
  permissionError?: string;
  /** The error deg360.log_access_denied returns. */
  logError?: string;
};

/** A stand-in for the Supabase server client with only the calls lib/auth makes. */
function fakeClient(options: FakeOptions = {}) {
  const { userId = USER_ID, roles = [], permission = false } = options;
  const calls: { rolesFor?: string; rpc?: unknown; logged: unknown[] } = { logged: [] };

  const client = {
    auth: {
      getClaims: async () => {
        if (options.claimsError) return { data: null, error: options.claimsError };
        return userId === null
          ? { data: null, error: null }
          : { data: { claims: { sub: userId } }, error: null };
      },
    },
    schema: (name: string) => {
      if (name === "deg360") {
        return {
          rpc: async (fn: string, args: unknown) => {
            expect(fn).toBe("log_access_denied");
            calls.logged.push(args);
            return { data: null, error: options.logError ? { message: options.logError } : null };
          },
        };
      }
      expect(name).toBe("ortak");
      return {
        from: (table: string) => {
          expect(table).toBe("user_roles");
          return {
            select: () => ({
              eq: async (column: string, value: string) => {
                expect(column).toBe("user_id");
                calls.rolesFor = value;
                return options.rolesError
                  ? { data: null, error: { message: options.rolesError } }
                  : { data: roles, error: null };
              },
            }),
          };
        },
        rpc: async (fn: string, args: unknown) => {
          expect(fn).toBe("has_permission");
          calls.rpc = args;
          return options.permissionError
            ? { data: null, error: { message: options.permissionError } }
            : { data: permission, error: null };
        },
      };
    },
  };

  return { supabase: client as unknown as ServerClient, calls };
}

const role = (key: string) => ({ expires_at: null, roles: { key, app_id: "degerlendirme" } });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getCurrentUser", () => {
  it("reads the role of the signed-in person", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("mentor")] });
    expect(await getCurrentUser(supabase)).toEqual({
      status: "ok",
      user: { id: USER_ID, role: "mentor" },
    });
    expect(calls.rolesFor).toBe(USER_ID);
  });

  it("is signed out without a verified token", async () => {
    const { supabase } = fakeClient({ userId: null });
    expect(await getCurrentUser(supabase)).toEqual({ status: "signed-out" });
  });

  it("is signed out when there is no session", async () => {
    const { supabase, calls } = fakeClient({ claimsError: new AuthSessionMissingError() });
    expect(await getCurrentUser(supabase)).toEqual({ status: "signed-out" });
    expect(calls.rolesFor).toBeUndefined();
  });

  it("is signed out with an empty sub", async () => {
    const { supabase } = fakeClient({ userId: "" });
    expect(await getCurrentUser(supabase)).toEqual({ status: "signed-out" });
  });

  it("throws a temporary auth error instead of signing out", async () => {
    const error = new AuthRetryableFetchError("fetch failed", 0);
    const { supabase, calls } = fakeClient({ claimsError: error });
    await expect(getCurrentUser(supabase)).rejects.toBe(error);
    expect(calls.rolesFor).toBeUndefined();
  });

  it("throws an auth server error (5xx)", async () => {
    const error = new AuthApiError("Auth server error", 503, "unexpected_failure");
    const { supabase } = fakeClient({ claimsError: error });
    await expect(getCurrentUser(supabase)).rejects.toBe(error);
  });

  it("logs and denies a person with two roles", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase } = fakeClient({ roles: [role("mentor"), role("katilimci")] });
    expect(await getCurrentUser(supabase)).toEqual({ status: "no-role", id: USER_ID });
    expect(log).toHaveBeenCalledOnce();
  });

  it("throws when the roles cannot be read", async () => {
    const { supabase } = fakeClient({ rolesError: "connection refused" });
    await expect(getCurrentUser(supabase)).rejects.toThrow("Could not read user roles");
  });
});

describe("requireRole", () => {
  it("allows a listed role and passes the client on", async () => {
    const { supabase } = fakeClient({ roles: [role("program_ekibi")] });
    const auth = await requireRole(["program_ekibi"], { supabase });
    expect(auth).toEqual({ ok: true, user: { id: USER_ID, role: "program_ekibi" }, supabase });
  });

  it("asks to sign in when there is no session", async () => {
    const { supabase } = fakeClient({ userId: null });
    expect(await requireRole(["program_ekibi"], { supabase })).toEqual({
      ok: false,
      message: "Oturum açmanız gerekiyor.",
    });
  });

  it("throws, not asks to sign in, when the auth service is down", async () => {
    const error = new AuthRetryableFetchError("Service unavailable", 503);
    const { supabase } = fakeClient({ claimsError: error });
    await expect(requireRole(["program_ekibi"], { supabase })).rejects.toBe(error);
  });

  it("explains a missing role", async () => {
    const { supabase } = fakeClient({ roles: [] });
    expect(await requireRole(["program_ekibi"], { supabase })).toEqual({
      ok: false,
      message: "Hesabınıza bu uygulama için rol atanmamış. Program ekibiyle görüşün.",
    });
  });

  it("denies a role that is not listed", async () => {
    const { supabase } = fakeClient({ roles: [role("katilimci")] });
    expect(await requireRole(["program_ekibi", "direktor"], { supabase })).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
  });
});

describe("requirePermission", () => {
  it("asks the database about this app's permission", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("program_ekibi")], permission: true });
    const auth = await requirePermission("period_questions", "create", { supabase });
    expect(auth.ok).toBe(true);
    expect(calls.rpc).toEqual({
      p_app: "degerlendirme",
      p_resource: "period_questions",
      p_action: "create",
    });
  });

  it("asks about another app's permission when options.app is given", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("program_ekibi")], permission: true });
    const auth = await requirePermission("iterations", "create", { supabase, app: "program" });
    expect(auth.ok).toBe(true);
    expect(calls.rpc).toEqual({ p_app: "program", p_resource: "iterations", p_action: "create" });
  });

  it("denies when the role lacks the permission", async () => {
    const { supabase } = fakeClient({ roles: [role("mentor")], permission: false });
    expect(await requirePermission("period_questions", "create", { supabase })).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
  });

  it("does not ask the database when there is no session", async () => {
    const { supabase, calls } = fakeClient({ userId: null, permission: true });
    expect((await requirePermission("period_questions", "create", { supabase })).ok).toBe(false);
    expect(calls.rpc).toBeUndefined();
  });

  it("throws when the permission cannot be checked", async () => {
    const { supabase } = fakeClient({ roles: [role("mentor")], permissionError: "timeout" });
    await expect(requirePermission("period_questions", "create", { supabase })).rejects.toThrow(
      "Could not check permission",
    );
  });
});

// CU-z8r3feamuj: every denial is logged here once, so screens and actions do not log on their own.
describe("denial log", () => {
  const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
  const logged = (resource: string, reason: string, periodId?: string) => ({
    p_resource: resource,
    p_detail: periodId ? { reason, period_id: periodId } : { reason },
  });

  it("logs a missing permission once as <resource>:<action>", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("mentor")], permission: false });
    await requirePermission("periods", "update", { supabase });
    expect(calls.logged).toEqual([logged("periods:update", "forbidden")]);
  });

  it("logs another app's missing permission once as <app>.<resource>:<action>", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("program_ekibi")], permission: false });
    expect(await requirePermission("sprints", "create", { supabase, app: "program" })).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
    expect(calls.logged).toEqual([logged("program.sprints:create", "forbidden")]);
  });

  it("logs a role that is not listed once as role:<roles>", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("katilimci")] });
    await requireRole(["program_ekibi", "direktor"], { supabase });
    expect(calls.logged).toEqual([logged("role:program_ekibi,direktor", "forbidden")]);
  });

  it("logs a person without a role as no_role, from both guards", async () => {
    const forRole = fakeClient({ roles: [] });
    await requireRole(["program_ekibi"], { supabase: forRole.supabase });
    expect(forRole.calls.logged).toEqual([logged("role:program_ekibi", "no_role")]);

    const forPermission = fakeClient({ roles: [], permission: true });
    await requirePermission("periods", "read", { supabase: forPermission.supabase });
    expect(forPermission.calls.logged).toEqual([logged("periods:read", "no_role")]);
    expect(forPermission.calls.rpc).toBeUndefined();
  });

  it("does not log a signed-out request", async () => {
    const { supabase, calls } = fakeClient({ userId: null });
    await requireRole(["program_ekibi"], { supabase, audit: { resource: "x" } });
    await requirePermission("periods", "update", { supabase, audit: { resource: "x" } });
    expect(calls.logged).toEqual([]);
  });

  it("does not log an allowed request", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("program_ekibi")], permission: true });
    expect((await requireRole(["program_ekibi"], { supabase })).ok).toBe(true);
    expect((await requirePermission("periods", "update", { supabase })).ok).toBe(true);
    expect(calls.logged).toEqual([]);
  });

  it("uses the name and the period given in audit; an invalid period id is left out", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("mentor")], permission: false });
    await requirePermission("periods", "update", {
      supabase,
      audit: { resource: "approve_results", periodId: PERIOD_ID },
    });
    await requireRole(["program_ekibi"], { supabase, audit: { resource: "send_reminder", periodId: "../x" } });
    expect(calls.logged).toEqual([
      logged("approve_results", "forbidden", PERIOD_ID),
      logged("send_reminder", "forbidden"),
    ]);
  });

  it("keeps the denial and writes only to the server log when the log fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase, calls } = fakeClient({ roles: [role("mentor")], permission: false, logError: "audit down" });

    expect(await requirePermission("periods", "update", { supabase })).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
    expect(await requireRole([], { supabase })).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(calls.logged).toHaveLength(2);
    expect(consoleError).toHaveBeenCalledWith("[access-denied]", expect.any(Error));
  });
});

describe("checkPermission", () => {
  it("answers the permission question without logging", async () => {
    const yes = fakeClient({ roles: [role("program_ekibi")], permission: true });
    expect(await checkPermission("periods", "update", { supabase: yes.supabase })).toBe(true);
    expect(yes.calls.rpc).toEqual({ p_app: "degerlendirme", p_resource: "periods", p_action: "update" });

    const no = fakeClient({ roles: [role("mentor")], permission: false });
    expect(await checkPermission("periods", "update", { supabase: no.supabase })).toBe(false);
    expect(no.calls.logged).toEqual([]);
  });

  it("asks another app's permission when app is given (e.g. ortak.sprints uses 'program')", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("program_ekibi")], permission: true });
    expect(await checkPermission("sprints", "create", { supabase, app: "program" })).toBe(true);
    expect(calls.rpc).toEqual({ p_app: "program", p_resource: "sprints", p_action: "create" });
    expect(calls.logged).toEqual([]);
  });

  it("is false without a session or a role, without asking the database or logging", async () => {
    const cases: FakeOptions[] = [{ userId: null }, { roles: [] }];
    for (const options of cases) {
      const { supabase, calls } = fakeClient({ ...options, permission: true });
      expect(await checkPermission("periods", "update", { supabase })).toBe(false);
      expect(calls.rpc).toBeUndefined();
      expect(calls.logged).toEqual([]);
    }
  });

  it("throws when the permission cannot be checked", async () => {
    const { supabase } = fakeClient({ roles: [role("mentor")], permissionError: "timeout" });
    await expect(checkPermission("periods", "update", { supabase })).rejects.toThrow("Could not check permission");
  });
});

describe("getCurrentRole", () => {
  it("returns the active role without logging", async () => {
    const { supabase, calls } = fakeClient({ roles: [role("mentor")] });
    expect(await getCurrentRole({ supabase })).toEqual({ status: "ok", role: "mentor" });
    expect(calls.logged).toEqual([]);
  });

  it("returns signed-out or no-role without logging", async () => {
    const signedOut = fakeClient({ userId: null });
    expect(await getCurrentRole({ supabase: signedOut.supabase })).toEqual({ status: "signed-out" });
    expect(signedOut.calls.logged).toEqual([]);

    const noRole = fakeClient({ roles: [] });
    expect(await getCurrentRole({ supabase: noRole.supabase })).toEqual({ status: "no-role" });
    expect(noRole.calls.logged).toEqual([]);
  });

  it("throws when roles cannot be read", async () => {
    const { supabase } = fakeClient({ rolesError: "timeout" });
    await expect(getCurrentRole({ supabase })).rejects.toThrow("Could not read user roles");
  });
});
