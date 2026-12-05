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
import "server-only";

import type { ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";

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

type Options = {
  /** For tests; by default a server client for this request is created. */
  supabase?: ServerClient;
  now?: Date;
};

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

async function authenticate(options: Options): Promise<AuthResult> {
  const supabase = options.supabase ?? (await createClient());
  const current = await getCurrentUser(supabase, options.now);

  if (current.status === "signed-out") return { ok: false, message: AUTH_MESSAGES.notSignedIn };
  if (current.status === "no-role") return { ok: false, message: AUTH_MESSAGES.noRole };
  return { ok: true, user: current.user, supabase };
}

/** Allows only the given roles. */
export async function requireRole(
  allowed: readonly Role[],
  options: Options = {},
): Promise<AuthResult> {
  const auth = await authenticate(options);
  if (!auth.ok) return auth;
  if (!allowed.includes(auth.user.role)) return { ok: false, message: AUTH_MESSAGES.forbidden };
  return auth;
}

/**
 * Allows people whose role has the permission in ortak.role_permissions,
 * e.g. ("period_questions", "create"). The database function
 * ortak.has_permission is the same one RLS uses, so both checks agree.
 */
export async function requirePermission(
  resource: string,
  action: "create" | "read" | "update" | "delete",
  options: Options = {},
): Promise<AuthResult> {
  const auth = await authenticate(options);
  if (!auth.ok) return auth;

  const { data, error } = await auth.supabase.schema("ortak").rpc("has_permission", {
    p_app: APP_ID,
    p_resource: resource,
    p_action: action,
  });
  if (error) throw new Error(`Could not check permission: ${error.message}`);
  if (data !== true) return { ok: false, message: AUTH_MESSAGES.forbidden };
  return auth;
}
