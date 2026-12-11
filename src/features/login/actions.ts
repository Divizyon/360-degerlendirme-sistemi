"use server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { AUTH_MESSAGES, ROLES, type Role } from "@/lib/auth/roles";

/**
 * Verifies right after the browser email-code sign-in (verifyOtp) that the authenticated user
 * holds exactly one active role in the 360 app (`degerlendirme`).
 * Users from other squads (no role) or with multiple roles are denied entry
 * and the denial is recorded via requireRole.
 */
export async function verifySignedInRoleAction(): Promise<
  ActionResult<{ role: Role }>
> {
  try {
    const auth = await requireRole(ROLES, { audit: { resource: "login" } });
    if (!auth.ok) {
      return auth;
    }
    return { ok: true, data: { role: auth.user.role } };
  } catch (error) {
    console.error("[verifySignedInRoleAction]", error);
    return { ok: false, message: AUTH_MESSAGES.signInFailed };
  }
}
