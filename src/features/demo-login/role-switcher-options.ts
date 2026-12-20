// TEMPORARY: demo sign-in for POs, to be removed before the showcase.
// Options of the role switcher (034): which demo account each segment signs in
// with and where it goes afterwards. Pure, no server or browser code.
import { getHomePath } from "@/features/login/home-path";
import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

export type RoleSwitcherOption = { role: Role; label: string };

/** Segments in display order; "Değerlendiren" is the mentor demo account. */
export const ROLE_SWITCHER_OPTIONS = [
  { role: "program_ekibi", label: "Program ekibi" },
  { role: "katilimci", label: "Katılımcı" },
  { role: "mentor", label: "Değerlendiren" },
] as const satisfies readonly RoleSwitcherOption[];

export type RoleSwitcherRole = (typeof ROLE_SWITCHER_OPTIONS)[number]["role"];

/** Page opened after switching: program team and participant → their home page, mentor → /degerlendirmelerim. */
export const ROLE_SWITCHER_TARGETS: Record<RoleSwitcherRole, string> = {
  // Efe (21 Ara): the same home page as after signing in (/genel-bakis), so the two cannot drift apart.
  program_ekibi: getHomePath({ status: "ok", role: "program_ekibi" }),
  katilimci: getHomePath({ status: "ok", role: "katilimci" }),
  mentor: "/degerlendirmelerim",
};

/** The segment of the signed-in role; null for a role without a segment (e.g. direktör) or no session. */
export function selectedSwitcherRole(role: Role | null): RoleSwitcherRole | null {
  return ROLE_SWITCHER_OPTIONS.find((option) => option.role === role)?.role ?? null;
}

export type RoleSwitchDeps = {
  /** demoLoginAction: signs in with the role's demo account. */
  login: (role: RoleSwitcherRole) => Promise<ActionResult<{ role: Role }>>;
  navigate: (path: string) => void;
};

/**
 * One switch: sign in with the segment's demo account, then open its page.
 * Returns the message to show, or null when the page is opening.
 */
export async function runRoleSwitch(role: RoleSwitcherRole, deps: RoleSwitchDeps): Promise<string | null> {
  try {
    const result = await deps.login(role);
    if (!result.ok) return result.message;
    deps.navigate(ROLE_SWITCHER_TARGETS[role]);
    return null;
  } catch {
    return AUTH_MESSAGES.signInFailed;
  }
}
