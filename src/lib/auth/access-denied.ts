// Log of denied access (US 3.2.3 AC3, CU-z8r3feamuj). requirePermission and
// requireRole call this on every denial, so screens and actions do not log
// on their own. The row goes to deg360.audit_log through
// deg360.log_access_denied (security definer, insert only).
//
// - A signed-out request is not logged: the function is open only to
//   authenticated users and records the person with auth.uid().
// - A failed write never changes the denial: it goes to the server log only.
// - A value from the browser is logged only when it is a valid uuid.
import { z } from "zod";

import type { ServerClient } from "./guard";

/**
 * The denied screen or action, written to audit_log.new_value.resource.
 * By default the permission ("periods:update") or the roles
 * ("role:program_ekibi"); a caller may pass its own name (US 3.2.3 names).
 */
export type AccessDeniedResource = string;

/** no_role: the person has no role in this app; forbidden: the role lacks the permission. */
export type AccessDeniedReason = "no_role" | "forbidden";

export type AccessDeniedEntry = {
  resource: AccessDeniedResource;
  reason: AccessDeniedReason;
  /** The requested period; null when it is not a valid uuid. */
  periodId: string | null;
};

export interface AccessDeniedDeps {
  /** Writes the entry. Required, so a real connection cannot forget it (typecheck fails). */
  logAccessDenied(entry: AccessDeniedEntry): Promise<void>;
  /** Technical details go to the server log only. */
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

/** The period id to log: a valid uuid, otherwise null. */
export function periodIdForLog(periodId: unknown): string | null {
  const parsed = periodIdSchema.safeParse(periodId);
  return parsed.success ? parsed.data : null;
}

/** Logs the denial; a failed write only goes to logError and never reaches the caller. */
export async function recordAccessDenied(deps: AccessDeniedDeps, entry: AccessDeniedEntry): Promise<void> {
  try {
    await deps.logAccessDenied(entry);
  } catch (error) {
    deps.logError?.(error);
  }
}

/** Writes one entry with deg360.log_access_denied. Throws when the database returns an error. */
export async function writeAccessDenied(supabase: ServerClient, entry: AccessDeniedEntry): Promise<void> {
  const detail: Record<string, string> = { reason: entry.reason };
  if (entry.periodId) detail.period_id = entry.periodId;
  const { error } = await supabase
    .schema("deg360")
    .rpc("log_access_denied", { p_resource: entry.resource, p_detail: detail });
  if (error) throw new Error(`Could not log access denial: ${error.message}`);
}
