// "Gönderildi" screen (design-rules v4 §6): after a form is sent, the primary
// button opens the rater's next waiting evaluation, or goes back to the task
// list when there is none. Pure business logic: Supabase comes in through deps
// (real deps in evaluation-actions.ts).

import { isRaterType } from "@/lib/rater-types";
import type { Database } from "@/types/database";

type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];
type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];

/** One of the rater's assignments, with its period, as read after a send. */
export type NextEvaluationCandidate = {
  id: string;
  status: DbAssignmentStatus;
  removedAt: string | null;
  periodStatus: DbPeriodStatus;
  periodEndsAt: string;
  /** deg360.rater_type. Prototype relations have no form, so they are never next. */
  raterType?: string;
};

/** Data returned to the form after a successful send. */
export type SubmitEvaluationOutcome = {
  /** The next evaluation the rater can fill in now; null when there is none. */
  nextAssignmentId: string | null;
};

/** Task statuses that still wait for the rater (Bekliyor, Devam ediyor). */
const WAITING_STATUSES: readonly DbAssignmentStatus[] = ["pending", "draft"];

/**
 * Picks the evaluation to open next: not the one just sent, not removed,
 * still waiting, in an active period that has not ended. The earliest deadline
 * comes first (same order as the task list); ties are broken by id so the
 * result is stable.
 */
export function pickNextEvaluation(
  candidates: readonly NextEvaluationCandidate[],
  currentAssignmentId: string,
  now: Date,
): string | null {
  const nowMs = now.getTime();
  const open = candidates.filter((candidate) => {
    if (candidate.id === currentAssignmentId) return false;
    if (candidate.removedAt != null) return false;
    if (candidate.raterType !== undefined && !isRaterType(candidate.raterType)) return false;
    if (!WAITING_STATUSES.includes(candidate.status)) return false;
    if (candidate.periodStatus !== "active") return false;
    const endsAt = Date.parse(candidate.periodEndsAt);
    return !Number.isNaN(endsAt) && endsAt > nowMs;
  });

  open.sort((a, b) => {
    const diff = Date.parse(a.periodEndsAt) - Date.parse(b.periodEndsAt);
    if (diff !== 0) return diff;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return open[0]?.id ?? null;
}

export type FindNextEvaluationDeps = {
  /** The signed-in rater's id, or null when it cannot be read. */
  currentUserId: () => Promise<string | null>;
  /** The rater's assignments with their period (RLS applies). */
  fetchCandidates: (userId: string) => Promise<NextEvaluationCandidate[]>;
  now: () => Date;
  logError: (error: unknown) => void;
};

/**
 * Finds the next evaluation after a successful send. The form is already sent,
 * so a read failure must not turn it into an error: it is logged and the
 * screen falls back to the task list (null).
 */
export async function findNextEvaluation(
  currentAssignmentId: string,
  deps: FindNextEvaluationDeps,
): Promise<string | null> {
  try {
    const userId = await deps.currentUserId();
    if (!userId) return null;
    const candidates = await deps.fetchCandidates(userId);
    return pickNextEvaluation(candidates, currentAssignmentId, deps.now());
  } catch (error) {
    deps.logError(error);
    return null;
  }
}
