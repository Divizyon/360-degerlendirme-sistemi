// Editing a draft period (US 1.1.3).
// Business rules only, no database access: Supabase comes in through `deps`
// (built in actions.ts), so the rules can be unit tested with fakes.
// The form rules are the same as for creating a period (AC1).

import { z } from "zod";

import type { RaterType } from "@/lib/rater-types";

import {
  type CreatePeriodResult,
  isUniqueViolation,
  toId,
  toIsoString,
} from "./create-period";
import type { PeriodAuthorization } from "./period-access";
import { EDIT_MESSAGES, MESSAGES } from "./period-messages";
import {
  createPeriodFormSchema,
  periodIdSchema,
  relationGroupsToRaterTypes,
  resolvePeerCountForSave,
} from "./schemas";

/** The columns an edit may change. `created_by` and `status` stay as they are. */
export type PeriodChanges = {
  sprint_id: number;
  team_id: number;
  starts_at: string;
  ends_at: string;
  assignment_rater_types: RaterType[];
  peer_count: number;
};

export interface UpdatePeriodDeps {
  /** Session and `periods.update` permission (lib/auth requirePermission). */
  authorize(): Promise<PeriodAuthorization>;
  /** A draft or active period of the same sprint and team, other than `excludePeriodId`. */
  findOpenPeriod(
    sprintId: number,
    teamId: number,
    excludePeriodId: string,
  ): Promise<{ id: string } | null>;
  /**
   * Updates the period only if it is still a draft, in one query
   * (`id = periodId and status = 'draft'`). Returns null when no row changed:
   * the period does not exist, is not visible, or is no longer a draft.
   * Must throw an error carrying `code` (e.g. "23505") on failure.
   */
  updateDraftPeriod(periodId: string, changes: PeriodChanges): Promise<{ id: string } | null>;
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

    // Import periods (US 2.2.1) have no sprint or team; this screen edits system periods only.
    if (parsed.data.source !== "system") return { ok: false, message: EDIT_MESSAGES.importPeriod };

    const sprintId = toId(parsed.data.sprintId);
    const teamId = toId(parsed.data.teamId);

    // 4. Only one draft or active period per sprint and team. This period
    // itself does not count, so saving it unchanged is allowed.
    const openPeriod = await deps.findOpenPeriod(sprintId, teamId, id.data);
    if (openPeriod) return conflict(openPeriod.id);

    // 5. Save, only while the period is a draft (AC4). Form values are Turkey
    // time; the database gets UTC ISO text.
    const changes: PeriodChanges = {
      sprint_id: sprintId,
      team_id: teamId,
      starts_at: toIsoString(parsed.data.startsAt),
      ends_at: toIsoString(parsed.data.endsAt),
      assignment_rater_types: relationGroupsToRaterTypes(parsed.data.relationGroups),
      peer_count: resolvePeerCountForSave(parsed.data.relationGroups, parsed.data.peerCount),
    };

    try {
      const updated = await deps.updateDraftPeriod(id.data, changes);
      if (!updated) return { ok: false, message: EDIT_MESSAGES.notFoundOrNotDraft };
      return { ok: true, data: { id: updated.id } };
    } catch (error) {
      // 6. Another period got the same sprint and team between step 4 and the
      // update; the unique index `periods_one_open_per_sprint_team` stopped it.
      if (!isUniqueViolation(error)) throw error;
      return conflict(await findOpenPeriodId(sprintId, teamId, id.data, deps));
    }
  } catch (error) {
    // 7. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: EDIT_MESSAGES.unexpected };
  }
}

function conflict(existingPeriodId: string | undefined): UpdatePeriodResult {
  return existingPeriodId
    ? { ok: false, message: MESSAGES.conflict, existingPeriodId }
    : { ok: false, message: MESSAGES.conflict };
}

/** After a race the conflicting period's id is looked up again; it is a bonus, not required. */
async function findOpenPeriodId(
  sprintId: number,
  teamId: number,
  excludePeriodId: string,
  deps: UpdatePeriodDeps,
): Promise<string | undefined> {
  try {
    return (await deps.findOpenPeriod(sprintId, teamId, excludePeriodId))?.id;
  } catch (error) {
    deps.logError?.(error);
    return undefined;
  }
}
