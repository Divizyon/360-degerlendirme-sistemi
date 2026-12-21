// TEMPORARY: demo sign-in for POs, to be removed before the showcase.
// Role switcher (034) for page headers. Server Component: whether demo sign-in
// is on is decided on the server, so a closed feature sends nothing to the
// browser. The selected segment is the role of the current session.
import { connection } from "next/server";
import { Suspense } from "react";

import { getCurrentRole } from "@/lib/auth/guard";

import { isDemoLoginEnabled } from "./config";
import { RoleSwitcherButtons } from "./role-switcher-buttons";
import { selectedSwitcherRole } from "./role-switcher-options";

export async function RoleSwitcher({ className }: { className?: string } = {}) {
  // The switch and the session are per request: never decided at build time.
  await connection();
  if (!isDemoLoginEnabled()) return null;
  const current = await getCurrentRole();
  const selected = selectedSwitcherRole(current.status === "ok" ? current.role : null);
  // Keyed by role: after a switch the buttons start fresh (unlocked, no old error),
  // also when both roles open the same page (mentor ↔ katılımcı: /degerlendirmelerim),
  // where the page does not change and only the refresh brings the new role.
  return <RoleSwitcherButtons key={selected ?? "none"} currentRole={selected} className={className} />;
}

/**
 * One-line use on a page: the switcher, right-aligned, behind its own
 * Suspense (it reads the session, so it streams under cacheComponents).
 */
export function RoleSwitcherBar() {
  return (
    <Suspense fallback={null}>
      <div className="mb-4 flex justify-end empty:hidden">
        <RoleSwitcher />
      </div>
    </Suspense>
  );
}
