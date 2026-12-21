// Deleting a draft period (US 1.1.3 AC2, AC4).
// Only a draft can be deleted, checked on the server (PR #209 review): a started,
// closed or published period keeps its answers and results. Deleting other statuses
// waits for a PO / Tech Lead decision (task 048 EK 1).
// Business rules only, no database access: Supabase comes in through `deps`
// (built in actions.ts), so the rules can be unit tested with fakes.
// The period's questions, assignments and results are removed by the
// database (on delete cascade).

import type { ActionResult } from "@/lib/action-result";

import type { PeriodAuthorization } from "./period-access";
import { DELETE_MESSAGES } from "./period-messages";
import { periodIdSchema } from "./schemas";

export interface DeletePeriodDeps {
  /** Session and `periods.delete` permission (lib/auth requirePermission). */
  authorize(): Promise<PeriodAuthorization>;
  /**
   * Deletes the period only while it is a draft whose results are not published, in one
   * query (`id = periodId and status = 'draft' and result_status <> 'published'`). Returns
   * false when no row was deleted: missing, not visible, or no longer a draft.
   */
  deleteDraftPeriod(periodId: string): Promise<boolean>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function deletePeriod(
  periodId: unknown,
  deps: DeletePeriodDeps,
): Promise<ActionResult> {
  try {
    // 1. Session and permission, before touching the database.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. The id comes from the browser; anything but a uuid cannot be a period.
    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: DELETE_MESSAGES.notFound };

    // 3. Delete, only while the period is a draft (AC4).
    if (!(await deps.deleteDraftPeriod(id.data))) {
      return { ok: false, message: DELETE_MESSAGES.notFoundOrNotDraft };
    }

    // 4. Success.
    return { ok: true, data: undefined };
  } catch (error) {
    // 5. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: DELETE_MESSAGES.unexpected };
  }
}
