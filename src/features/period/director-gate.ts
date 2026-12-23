import "server-only";

import { requireRole, type AuthResult } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";

const ALLOWED_ROLES = ROLES.filter((role) => role !== "direktor");

/**
 * Period pages are closed to the directorate (Efe, 23 Ara). The database lets it read person rows
 * because the averages are computed from them; showing only averages is the screens' job (ADR-0005,
 * US 6.3.1 update). Call it before any data is read. Other roles go on to the page's own
 * permission check; a denial is logged like every other one.
 */
export async function requireNonDirector(resource: string, periodId?: string): Promise<AuthResult> {
  return requireRole(ALLOWED_ROLES, { audit: { resource, periodId } });
}
