// Editing a draft period (US 1.1.3).
// Business rules only, no database access: Supabase comes in through `deps`
// (built in actions.ts), so the rules can be unit tested with fakes.
// The form rules are the same as for creating a period (AC1).

import { z } from "zod";

import type { RaterType } from "@/lib/rater-types";

import {
  assignmentColumns,
  type CreatePeriodResult,
  isUniqueViolation,
  periodConflict,
  ROUND_ATTEMPTS,
  toId,
  toIsoString,
} from "./create-period";
import type { PeriodAuthorization } from "./period-access";
import { EDIT_MESSAGES, MESSAGES } from "./period-messages";
import {
  createPeriodFormSchema,
  isInventorySource,
  type PeriodFormSource,
  periodIdSchema,
} from "./schemas";

/** Raised by the database with a rule's message (e.g. an inventory with answers gets a new iteration). */
const RAISE_EXCEPTION = "P0001";

/** The columns an edit may change. `created_by`, `source` and `status` stay as they are. */
export type PeriodChanges = {
  sprint_id: number;
  team_id: number;
  starts_at: string;
  ends_at: string;
  assignment_rater_types: RaterType[];
  /** Left out for an inventory. */
  peer_count?: number;
  /** Set only when a system period moves to another sprint or squad. */
  round?: number;
};

export interface UpdatePeriodDeps {
  /** Session and `periods.update` permission (lib/auth requirePermission). */
  authorize(): Promise<PeriodAuthorization>;
  /** The blocking period (see CreatePeriodDeps), other than `excludePeriodId`. */
  findOpenPeriod(
    sprintId: number,
    teamId: number,
    source: PeriodFormSource,
    excludePeriodId: string,
  ): Promise<{ id: string } | null>;
  /** Sprint and squad the period has now; null when it is not visible. */
  getPeriodScope(periodId: string): Promise<{ sprintId: number | null; teamId: number | null } | null>;
  /** The next round of a system period in this sprint and squad (deg360.next_period_round). */
  nextRound(sprintId: number, teamId: number, source: PeriodFormSource): Promise<number>;
  /**
   * Updates the period only if it is still a draft of this source, in one query.
   * The source comes from the browser, so it is checked, never written. Returns
   * null when no row changed: the period does not exist, is not visible, is of
   * another source, or is no longer a draft.
   * Must throw an error carrying `code` (e.g. "23505") on failure.
   */
  updateDraftPeriod(
    periodId: string,
    source: PeriodFormSource,
    changes: PeriodChanges,
  ): Promise<{ id: string } | null>;
  now(): Date;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

/** Same shape as the create result: the form handles both the same way. */
export type UpdatePeriodResult = CreatePeriodResult;

export async function updatePeriod(
  periodId: unknown,
  input: unknown,
  deps: UpdatePeriodDeps,
): Promise<UpdatePeriodResult> {
  try {
    // 1. Session and permission, before reading the input or the database.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. The id comes from the browser; anything but a uuid cannot be a period.
    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: EDIT_MESSAGES.notFound };

    // 3. Same schema as the form and as creating a period (ADR-0007).
    const parsed = createPeriodFormSchema(deps.now).safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    // Peer import periods (US 2.2.1) have no sprint or team; this screen does not edit them.
    const { source } = parsed.data;
    if (source === "peer_import") return { ok: false, message: EDIT_MESSAGES.importPeriod };

    const sprintId = toId(parsed.data.sprintId);
    const teamId = toId(parsed.data.teamId);

    // 4. Inventory: only one per sprint and squad (same rule as creating). This period
    // itself does not count, so saving it unchanged is allowed. A system period has
    // no such limit: several evaluations per sprint and squad (Efe, 21 Ara).
    if (isInventorySource(source)) {
      const openPeriod = await deps.findOpenPeriod(sprintId, teamId, source, id.data);
      if (openPeriod) return periodConflict(source, openPeriod.id);
    }

    // 5. Save, only while the period is a draft (AC4). Form values are Turkey
    // time; the database gets UTC ISO text.
    const changes: PeriodChanges = {
      sprint_id: sprintId,
      team_id: teamId,
      starts_at: toIsoString(parsed.data.startsAt),
      ends_at: toIsoString(parsed.data.endsAt),
      ...assignmentColumns(parsed.data),
    };

    if (source === "system") return await updateSystemPeriod(id.data, sprintId, teamId, changes, deps);

    try {
      const updated = await deps.updateDraftPeriod(id.data, source, changes);
      if (!updated) return { ok: false, message: EDIT_MESSAGES.notFoundOrNotDraft };
      return { ok: true, data: { id: updated.id } };
    } catch (error) {
      // 6. Another period got the same sprint and team between step 4 and the
      // update; the unique index `periods_one_open_per_sprint_team` stopped it.
      if (isInventorySource(source) && isRaisedByRule(error)) {
        return { ok: false, message: EDIT_MESSAGES.inventoryHasAnswers };
      }
      if (!isUniqueViolation(error)) throw error;
      return periodConflict(source, await findOpenPeriodId(sprintId, teamId, source, id.data, deps));
    }
  } catch (error) {
    // 7. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: EDIT_MESSAGES.unexpected };
  }
}

/**
 * A system period keeps its round while it stays in its sprint and squad. Moved,
 * it takes the next round there (one retry when someone saves the same at once).
 */
async function updateSystemPeriod(
  periodId: string,
  sprintId: number,
  teamId: number,
  changes: PeriodChanges,
  deps: UpdatePeriodDeps,
): Promise<UpdatePeriodResult> {
  const scope = await deps.getPeriodScope(periodId);
  if (!scope) return { ok: false, message: EDIT_MESSAGES.notFoundOrNotDraft };
  const moved = scope.sprintId !== sprintId || scope.teamId !== teamId;

  for (let attempt = 1; ; attempt += 1) {
    const round = moved ? { round: await deps.nextRound(sprintId, teamId, "system") } : {};
    try {
      const updated = await deps.updateDraftPeriod(periodId, "system", { ...changes, ...round });
      if (!updated) return { ok: false, message: EDIT_MESSAGES.notFoundOrNotDraft };
      return { ok: true, data: { id: updated.id } };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      if (!moved || attempt >= ROUND_ATTEMPTS) return { ok: false, message: MESSAGES.roundConflict };
    }
  }
}

function isRaisedByRule(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === RAISE_EXCEPTION
  );
}

/** After a race the conflicting period's id is looked up again; it is a bonus, not required. */
async function findOpenPeriodId(
  sprintId: number,
  teamId: number,
  source: PeriodFormSource,
  excludePeriodId: string,
  deps: UpdatePeriodDeps,
): Promise<string | undefined> {
  try {
    return (await deps.findOpenPeriod(sprintId, teamId, source, excludePeriodId))?.id;
  } catch (error) {
    deps.logError?.(error);
    return undefined;
  }
}
