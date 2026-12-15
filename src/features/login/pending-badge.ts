import type { AssignedEvaluationsSummary } from "@/features/evaluation/assigned-evaluations";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/auth/roles";

import { roleHasPendingBadge } from "./nav-items";

export type AssignedEvaluationsCounts = Pick<
  AssignedEvaluationsSummary,
  "totalCount" | "completedCount"
>;

/**
 * Computes the pending evaluation badge count (`totalCount - completedCount`).
 * Returns `0` when the loader fails or counts yield a non-positive difference.
 */
export function computePendingEvaluationCount(
  result: ActionResult<AssignedEvaluationsCounts>,
): number {
  if (!result.ok) return 0;
  return Math.max(0, result.data.totalCount - result.data.completedCount);
}

/**
 * Resolves the pending evaluation badge count for the given role.
 * Skips loading when the role's menu has no pending badge and returns `0` on error.
 */
export async function resolvePendingEvaluationCount(
  role: Role,
  loadAssigned: () => Promise<ActionResult<AssignedEvaluationsCounts>>,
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
  loadAssigned: () => Promise<ActionResult<AssignedEvaluationsCounts>>,
): Promise<number> | null {
  if (!roleHasPendingBadge(role)) return null;
  return resolvePendingEvaluationCount(role, loadAssigned);
}
