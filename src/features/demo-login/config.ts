// TEMPORARY: demo sign-in for POs, to be removed before the showcase.
// Every value is read on the server only; none of them may get a
// NEXT_PUBLIC_ prefix, or it would be sent to the browser.
import "server-only";

import type { Role } from "@/lib/auth/roles";

/** Env variable that holds each role's demo account email. */
const EMAIL_ENV_BY_ROLE = {
  program_ekibi: "DEMO_EMAIL_PROGRAM_EKIBI",
  direktor: "DEMO_EMAIL_DIREKTOR",
  mentor: "DEMO_EMAIL_MENTOR",
  katilimci: "DEMO_EMAIL_KATILIMCI",
} as const satisfies Record<Role, string>;

export type DemoCredentials = { email: string; password: string };

/** Only the exact value "true" turns the feature on. */
export function isDemoLoginEnabled(): boolean {
  return process.env.DEMO_LOGIN_ENABLED === "true";
}

/**
 * The role's demo account, or null when the feature is off or the role's
 * email or the shared password is not set.
 */
export function getDemoCredentials(role: Role): DemoCredentials | null {
  if (!isDemoLoginEnabled()) return null;

  const email = process.env[EMAIL_ENV_BY_ROLE[role]]?.trim();
  const password = process.env.DEMO_LOGIN_PASSWORD;
  if (!email || !password) return null;

  return { email, password };
}
