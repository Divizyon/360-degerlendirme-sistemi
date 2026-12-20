// Deleting a period (US 1.1.3 AC2).
// LOCAL PROTOTYPE ONLY (task 048 EK 1, user 20 Dec): a period in any status can
// be deleted, not only a draft. This departs from US 1.1.3 AC4 and needs a PO /
// Tech Lead decision before it can go into a real PR.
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
   * Deletes the period whatever its status (`id = periodId`). Returns false
   * when no row was deleted: the period does not exist or is not visible.
   */
  deletePeriodById(periodId: string): Promise<boolean>;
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

    // 3. Delete, in any status (prototype; see the note at the top).
    if (!(await deps.deletePeriodById(id.data))) {
      return { ok: false, message: DELETE_MESSAGES.notFound };
    }

    // 4. Success.
    return { ok: true, data: undefined };
  } catch (error) {
    // 5. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: DELETE_MESSAGES.unexpected };
  }
}
