// Session and role check: the first step of every Server Action
// (ADR-0005, ADR-0013). Hiding a button is not access control; Server
// Actions can be called directly, so the check runs on the server.
//
//   const auth = await requireRole(["program_ekibi"]);
//   if (!auth.ok) return auth;           // { ok: false, message }
//   auth.user.id; auth.supabase.from(...)
//
// Expected denials (no session, wrong role) are returned. Unexpected
// failures (auth service or database unreachable) are thrown, as ADR-0013 says.
// Every denial except "signed out" is logged here once (access-denied.ts);
// to only decide what to show, use checkPermission, which does not log.
import "server-only";

import type { ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";

import { type AccessDeniedReason, periodIdForLog, recordAccessDenied, writeAccessDenied } from "./access-denied";
import { readUserId } from "./claims";
import { APP_ID, AUTH_MESSAGES, pickActiveRole, type Role, userRoleRowsSchema } from "./roles";

export type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type AuthUser = { id: string; role: Role };

export type AuthResult =
  | { ok: true; user: AuthUser; supabase: ServerClient }
  | Extract<ActionResult<never>, { ok: false }>;

export type CurrentUser =
  | { status: "signed-out" }
  | { status: "no-role"; id: string }
  | { status: "ok"; user: AuthUser };

export type RoleCheckResult =
  | { status: "signed-out" }
  | { status: "no-role" }
  | { status: "ok"; role: Role };

type Options = {
  /** For tests; by default a server client for this request is created. */
  supabase?: ServerClient;
  now?: Date;
};

/**
 * How a denial is logged. By default the resource is the permission
 * ("periods:update") or the roles ("role:program_ekibi"); pass a name to keep
 * an older one (e.g. "approve_results"). periodId is logged only when it is a
 * valid uuid, so a raw value from the browser can be passed as it is.
 */
export type AuditOptions = { resource?: string; periodId?: unknown };

type GuardOptions = Options & { audit?: AuditOptions };

type PermissionOptions = GuardOptions & {
  /**
   * The app whose permission is asked (ortak.has_permission p_app). Defaults
   * to this app (APP_ID). Another app is needed when a table's RLS checks that
   * app's permission, e.g. ortak.iterations and ortak.sprints use "program".
   */
  app?: string;
};

type Action = "create" | "read" | "update" | "delete";

/**
 * Reads the signed-in person and their role. Uses getClaims(), which
 * verifies the token; getSession() is not trusted on the server.
 * A missing or invalid session is "signed-out"; a temporary auth error
 * (network, Supabase 5xx) is thrown, not shown as "please sign in".
 * Pages and layouts can use this to decide what to show or where to redirect.
 */
export async function getCurrentUser(
  supabase: ServerClient,
  now: Date = new Date(),
): Promise<CurrentUser> {
  const id = readUserId(await supabase.auth.getClaims());
  if (!id) return { status: "signed-out" };

  const result = await supabase
    .schema("ortak")
    .from("user_roles")
    .select("expires_at, roles(key, app_id)")
    .eq("user_id", id);
  if (result.error) {
    throw new Error(`Could not read user roles: ${result.error.message}`);
  }

  const role = pickActiveRole(userRoleRowsSchema.parse(result.data), now);
  if (!role.ok) {
    if (role.reason === "several") {
      console.error(`User ${id} has more than one role in ${APP_ID}; access denied.`);
    }
    return { status: "no-role", id };
  }

  return { status: "ok", user: { id, role: role.role } };
}

type Authenticated =
  | { status: "denied"; message: string; reason: AccessDeniedReason | null }
  | { status: "ok"; result: Extract<AuthResult, { ok: true }> };

/** The reason comes from getCurrentUser, not from the message; signed-out has none (not logged). */
async function authenticate(supabase: ServerClient, now?: Date): Promise<Authenticated> {
  const current = await getCurrentUser(supabase, now);

  if (current.status === "signed-out") {
    return { status: "denied", message: AUTH_MESSAGES.notSignedIn, reason: null };
  }
  if (current.status === "no-role") {
    return { status: "denied", message: AUTH_MESSAGES.noRole, reason: "no_role" };
  }
  return { status: "ok", result: { ok: true, user: current.user, supabase } };
}

async function hasPermission(
  supabase: ServerClient,
  resource: string,
  action: Action,
  app: string = APP_ID,
): Promise<boolean> {
  const { data, error } = await supabase.schema("ortak").rpc("has_permission", {
    p_app: app,
    p_resource: resource,
    p_action: action,
  });
  if (error) throw new Error(`Could not check permission: ${error.message}`);
  return data === true;
}

/**
 * Logs a denial and returns it unchanged. Awaited, so the row is written
 * before the response; a failed write only goes to the server log.
 */
async function deny(
  supabase: ServerClient,
  reason: AccessDeniedReason,
  defaultResource: string,
  audit: AuditOptions | undefined,
  message: string,
): Promise<AuthResult> {
  await recordAccessDenied(
    {
      logAccessDenied: (entry) => writeAccessDenied(supabase, entry),
      logError: (error) => console.error("[access-denied]", error),
    },
    { resource: audit?.resource ?? defaultResource, reason, periodId: periodIdForLog(audit?.periodId) },
  );
  return { ok: false, message };
}

/**
 * Allows only the given roles. A denial is logged once (signed-out is not);
 * the default resource is "role:<roles>".
 */
export async function requireRole(
  allowed: readonly Role[],
  options: GuardOptions = {},
): Promise<AuthResult> {
  const supabase = options.supabase ?? (await createClient());
  const resource = `role:${allowed.join(",")}`;
  const auth = await authenticate(supabase, options.now);
  if (auth.status === "denied") {
    if (auth.reason === null) return { ok: false, message: auth.message };
    return deny(supabase, auth.reason, resource, options.audit, auth.message);
  }
  if (!allowed.includes(auth.result.user.role)) {
    return deny(supabase, "forbidden", resource, options.audit, AUTH_MESSAGES.forbidden);
  }
  return auth.result;
}

/**
 * Allows people whose role has the permission in ortak.role_permissions,
 * e.g. ("period_questions", "create"). The database function
 * ortak.has_permission is the same one RLS uses, so both checks agree.
 * A denial is logged once (signed-out is not); the default resource is
 * "<resource>:<action>" ("<app>.<resource>:<action>" for another app's
 * permission, see options.app). To only decide whether to show something, use
 * checkPermission, which does not log.
 */
export async function requirePermission(
  resource: string,
  action: Action,
  options: PermissionOptions = {},
): Promise<AuthResult> {
  const supabase = options.supabase ?? (await createClient());
  const app = options.app ?? APP_ID;
  const logged = app === APP_ID ? `${resource}:${action}` : `${app}.${resource}:${action}`;
  const auth = await authenticate(supabase, options.now);
  if (auth.status === "denied") {
    if (auth.reason === null) return { ok: false, message: auth.message };
    return deny(supabase, auth.reason, logged, options.audit, auth.message);
  }
  if (!(await hasPermission(supabase, resource, action, app))) {
    return deny(supabase, "forbidden", logged, options.audit, AUTH_MESSAGES.forbidden);
  }
  return auth.result;
}

/**
 * Only answers "may this person do it?" to decide what to show (a button, a
 * section). Not access control and not logged: a gate must use
 * requirePermission. Signed out or without a role is false.
 */
export async function checkPermission(
  resource: string,
  action: Action,
  options: Options & Pick<PermissionOptions, "app"> = {},
): Promise<boolean> {
  const supabase = options.supabase ?? (await createClient());
  const current = await getCurrentUser(supabase, options.now);
  if (current.status !== "ok") return false;
  return hasPermission(supabase, resource, action, options.app ?? APP_ID);
}

/**
 * Only reads the person's active role to decide what to show (a menu, a
 * login message). Not access control and not logged: a gate must use
 * requireRole.
 */
export async function getCurrentRole(options: Options = {}): Promise<RoleCheckResult> {
  const supabase = options.supabase ?? (await createClient());
  const current = await getCurrentUser(supabase, options.now);
  if (current.status === "ok") return { status: "ok", role: current.user.role };
  return { status: current.status };
}
