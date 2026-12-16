// Data for the edit page of a draft period (US 1.1.3).
// Business rules only, no database access: Supabase comes in through `deps`
// (see period-edit-data.ts), so the rules can be unit tested with fakes.

import type { ActionResult } from "@/lib/action-result";
import type { RaterType } from "@/lib/rater-types";

import { toIstanbulDateTimeLocal } from "./date-time";
import {
  toSprintOptions,
  toTeamOptions,
  type SelectOption,
  type SprintRow,
  type TeamRow,
  type TeamSelectOption,
} from "./load-period-form-options";
import type { PeriodAuthorization } from "./period-access";
import { EDIT_MESSAGES } from "./period-messages";
import { EDITABLE_DB_STATUS } from "./period-status";
import {
  isInventorySource,
  periodIdSchema,
  raterTypesToRelationGroups,
  type PeriodFormSource,
  type PeriodFormValues,
} from "./schemas";

/** The columns of `deg360.periods` the edit page needs. */
export type PeriodForEditRow = {
  id: string;
  /** deg360.period_source; "peer_import" periods are not edited here (US 2.2.1). */
  source: string;
  /** Null for periods imported from older records. */
  sprintId: number | null;
  teamId: number | null;
  startsAt: string;
  endsAt: string;
  status: string;
  assignmentRaterTypes: readonly RaterType[];
  peerCount: number;
};

export type PeriodForEdit = {
  period: { id: string; values: PeriodFormValues; activeAssignmentCount: number };
  sprints: SelectOption[];
  teams: TeamSelectOption[];
};

export interface LoadPeriodForEditDeps {
  /** Session and `periods.update` permission (lib/auth requirePermission). */
  authorize(): Promise<PeriodAuthorization>;
  /** The period, or null when it does not exist or is not visible. */
  getPeriod(periodId: string): Promise<PeriodForEditRow | null>;
  listSprints(): Promise<SprintRow[]>;
  listTeams(): Promise<TeamRow[]>;
  listTeamMemberCounts?(): Promise<Readonly<Record<number, number>>>;
  /** Counts non-removed (`removed_at IS NULL`) assignments of the draft period. */
  countActiveAssignments?(periodId: string): Promise<number>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function loadPeriodForEdit(
  periodId: unknown,
  deps: LoadPeriodForEditDeps,
): Promise<ActionResult<PeriodForEdit>> {
  try {
    // 1. Session and permission, before reading anything.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. The id comes from the address bar.
    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: EDIT_MESSAGES.notFound };

    // 3. The period itself; only drafts can be edited (AC4).
    const row = await deps.getPeriod(id.data);
    if (!row) return { ok: false, message: EDIT_MESSAGES.notFound };
    if (row.status !== EDITABLE_DB_STATUS) {
      return { ok: false, message: EDIT_MESSAGES.notEditable };
    }
    const { source } = row;
    if (source !== "system" && !isInventorySource(source)) {
      return { ok: false, message: EDIT_MESSAGES.importPeriod };
    }

    // 4. The same lists, in the same order, as the create form.
    const [sprintRows, teamRows, memberCounts, activeAssignmentCount] =
      await Promise.all([
        deps.listSprints(),
        deps.listTeams(),
        deps.listTeamMemberCounts
          ? deps.listTeamMemberCounts()
          : Promise.resolve(undefined),
        deps.countActiveAssignments
          ? deps.countActiveAssignments(row.id)
          : Promise.resolve(0),
      ]);

    return {
      ok: true,
      data: {
        period: { id: row.id, values: toFormValues(row, source), activeAssignmentCount },
        sprints: toSprintOptions(sprintRows),
        teams: toTeamOptions(teamRows, memberCounts),
      },
    };
  } catch (error) {
    // 5. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: EDIT_MESSAGES.loadFailed };
  }
}

/** Form values are text: ids as <select> values, dates as Turkey time. */
function toFormValues(row: PeriodForEditRow, source: PeriodFormSource): PeriodFormValues {
  return {
    source,
    title: "",
    sprintId: row.sprintId === null ? "" : String(row.sprintId),
    teamId: row.teamId === null ? "" : String(row.teamId),
    relationGroups: raterTypesToRelationGroups(row.assignmentRaterTypes),
    peerCount: String(row.peerCount),
    startsAt: toIstanbulDateTimeLocal(new Date(row.startsAt)),
    endsAt: toIstanbulDateTimeLocal(new Date(row.endsAt)),
  };
}
