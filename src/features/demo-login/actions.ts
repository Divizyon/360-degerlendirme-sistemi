"use server";

// TEMPORARY: demo sign-in for POs, to be removed before the showcase.

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { getDemoCredentials, isDemoLoginEnabled } from "./config";
import { DEMO_LOGIN_MESSAGES, demoLoginRoleSchema } from "./schemas";

/**
 * Signs in with the chosen role's demo account (email and password from env)
 * and checks that the account really holds that role.
 *
 * There is no session before sign-in, so the order is: feature switch → Zod →
 * signInWithPassword → requireRole. The role check gets the same client: it
 * holds the new session, which a fresh client might not read from the cookies
 * yet. If the check fails the session is closed again, so nobody stays signed
 * in with the wrong role.
 *
 * `role` is unknown on purpose: a Server Action can be called with any value.
 */
export async function demoLoginAction(
  role: unknown,
): Promise<ActionResult<{ role: Role }>> {
  if (!isDemoLoginEnabled()) {
    return { ok: false, message: DEMO_LOGIN_MESSAGES.disabled };
  }

  const parsed = demoLoginRoleSchema.safeParse(role);
  if (!parsed.success) {
    return { ok: false, message: DEMO_LOGIN_MESSAGES.invalidRole };
  }
  const requestedRole = parsed.data;

  const credentials = getDemoCredentials(requestedRole);
  if (!credentials) {
    return { ok: false, message: DEMO_LOGIN_MESSAGES.notConfigured };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) {
    // Only the role and the error code are logged, never the email.
    console.error("[demoLoginAction] sign-in failed", {
      role: requestedRole,
      code: error.code,
    });
    return { ok: false, message: DEMO_LOGIN_MESSAGES.signInFailed };
  }

  // A session exists from here on; every failure below must close it.
  let auth: Awaited<ReturnType<typeof requireRole>>;
  try {
    auth = await requireRole([requestedRole], {
      supabase,
      audit: { resource: "demo-login" },
    });
  } catch (error) {
    await signOutQuietly(supabase);
    throw error;
  }

  if (!auth.ok) {
    await signOutQuietly(supabase);
    return { ok: false, message: DEMO_LOGIN_MESSAGES.roleMismatch };
  }

  return { ok: true, data: { role: auth.user.role } };
}

/**
 * Closes only this session ("local"). The default scope ("global") would
 * sign out everyone using the same shared demo account.
 * A failed sign-out must not hide the message from the person.
 */
async function signOutQuietly(supabase: ServerClient) {
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) console.error("[demoLoginAction] signOut failed", error);
  } catch (error) {
    console.error("[demoLoginAction] signOut failed", error);
  }
}
