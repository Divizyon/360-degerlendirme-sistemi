"use server";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

/**
 * Verifies right after browser signInWithPassword that the authenticated user
 * holds exactly one active role in the 360 app (`degerlendirme`).
 * Users from other squads (no role) or with multiple roles are denied entry.
 */
export async function verifySignedInRoleAction(): Promise<
  ActionResult<{ role: Role }>
> {
  try {
    const supabase = await createClient();
    const current = await getCurrentUser(supabase);

    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }
    return { ok: true, data: { role: current.user.role } };
  } catch (error) {
    console.error("[verifySignedInRoleAction]", error);
    return { ok: false, message: AUTH_MESSAGES.signInFailed };
  }
}
