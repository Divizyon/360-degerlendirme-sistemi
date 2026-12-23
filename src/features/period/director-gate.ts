import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getCurrentRole, requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";

/** The directorate's own screen: program and team averages only. */
export const DIRECTOR_HOME = "/sonuclar/ekipler";

const OTHER_ROLES = ROLES.filter((role) => role !== "direktor");

/**
 * The period pages (/donemler and everything below) are closed to the directorate (Efe, 23 Ara). The
 * database lets it read person rows because the averages are computed from them; showing only averages
 * is the screens' job (ADR-0005, US 6.3.1 update). First statement of every page's content, before any
 * data is read: the denial is logged and the director goes to "Sonuçlar". For everybody else nothing
 * happens here; the page's own permission check decides.
 */
export async function redirectDirector(): Promise<void> {
  // The role check reads the clock (role expiry): wait for a real request first (cacheComponents).
  await connection();
  const current = await getCurrentRole();
  if (current.status !== "ok" || current.role !== "direktor") return;
  await requireRole(OTHER_ROLES, { audit: { resource: "periods_page" } });
  redirect(DIRECTOR_HOME);
}
