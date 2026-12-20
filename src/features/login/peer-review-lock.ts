import type { Role } from "@/lib/auth/roles";

import { roleHasPeerReviewLock } from "./nav-items";

/**
 * Starts the peer-review access check for the menu lock icon without awaiting it.
 * Returns `null` for roles whose menu has no locked item. A failed check counts as
 * "has access" so the menu never shows a misleading lock; the page does the real check.
 */
export function createPeerReviewAccessPromise(
  role: Role,
  hasAccess: () => Promise<boolean>,
): Promise<boolean> | null {
  if (!roleHasPeerReviewLock(role)) return null;
  return hasAccess().catch((error: unknown) => {
    console.error("[AppShell] peer review access", error);
    return true;
  });
}
