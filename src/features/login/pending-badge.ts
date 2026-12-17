import type { EvaluationTaskStatus } from "@/features/evaluation/assigned-evaluations";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/auth/roles";

import { roleHasPendingBadge } from "./nav-items";

export type AssignedEvaluationsForBadge = {
  items: readonly { status: EvaluationTaskStatus }[];
};

/** Tasks the person can still act on. `not_completed` ("Süresi geçti") is closed and never counts. */
const ACTIONABLE_STATUSES: readonly EvaluationTaskStatus[] = ["assigned", "draft"];

/**
 * Computes the pending evaluation badge count: only tasks still open for the user
 * (`assigned` and `draft`). Completed and `not_completed` tasks are not counted.
 * Returns `0` when the loader fails.
 */
export function computePendingEvaluationCount(
  result: ActionResult<AssignedEvaluationsForBadge>,
): number {
  if (!result.ok) return 0;
  return result.data.items.filter((item) => ACTIONABLE_STATUSES.includes(item.status)).length;
}

/**
 * Resolves the pending evaluation badge count for the given role.
 * Skips loading when the role's menu has no pending badge and returns `0` on error.
 */
export async function resolvePendingEvaluationCount(
  role: Role,
  loadAssigned: () => Promise<ActionResult<AssignedEvaluationsForBadge>>,
): Promise<number> {
  if (!roleHasPendingBadge(role)) return 0;

  try {
    const result = await loadAssigned();
    return computePendingEvaluationCount(result);
  } catch (error) {
    console.error("[AppShell]", error);
    return 0;
  }
}

/**
 * Starts loading the pending evaluation count without awaiting it so the layout
 * shell can stream immediately. Returns `null` for roles without a pending badge.
 */
export function createPendingEvaluationCountPromise(
  role: Role,
  loadAssigned: () => Promise<ActionResult<AssignedEvaluationsForBadge>>,
): Promise<number> | null {
  if (!roleHasPendingBadge(role)) return null;
  return resolvePendingEvaluationCount(role, loadAssigned);
}
