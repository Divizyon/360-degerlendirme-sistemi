// Creating a draft period (US 1.1.1).
// Several evaluations per sprint and squad (Efe, 21 Ara): a system period no longer
// waits for the open one to close. The database gives it the next round (1., 2.
// değerlendirme…; trigger periods_set_round, with a lock against parallel saves),
// so nothing here sends a round. Inventories keep the old rule (one per sprint and squad).
// This file holds the business rules only. It does not talk to the database
// itself: everything that needs Supabase comes in through `deps`, so the rules
// can be unit tested with fakes. The real `deps` are built in `actions.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { RaterType } from "@/lib/rater-types";

import { parseIstanbulDateTime } from "./date-time";
import type { PeriodAuthorization } from "./period-access";
import { MESSAGES } from "./period-messages";
import {
  createPeriodFormSchema,
  isInventorySource,
  isPositiveIntegerText,
  relationGroupsToRaterTypes,
  resolvePeerCountForSave,
  type PeriodFormSource,
  type PeriodFormValues,
} from "./schemas";

export { MESSAGES };

/** Postgres error code for a unique constraint violation. */
export const UNIQUE_VIOLATION = "23505";

/** Moving a draft to another sprint or squad takes the next round there; one retry on a clash. */
export const ROUND_ATTEMPTS = 2;

/**
 * The row sent to `deg360.periods`. `status` is left out: the database sets it to 'draft'.
 * System and inventory periods have a sprint and a team; a peer import period (US 2.2.1) has a title instead.
 */
export type NewPeriodRow = {
  source: PeriodFormSource;
  sprint_id: number | null;
  team_id: number | null;
  title: string | null;
  starts_at: string;
  ends_at: string;
  assignment_rater_types?: RaterType[];
  peer_count?: number;
  created_by: string;
};

export interface CreatePeriodDeps {
  /** Checks session, active role, and `periods:create` permission (`lib/auth`). */
  authorize(): Promise<PeriodAuthorization>;
  /**
   * The period of the same sprint, team and source that blocks a new one, if any:
   * a draft or active one, and for an inventory also a closed one (AC5).
   */
  findOpenPeriod(
    sprintId: number,
    teamId: number,
    source: PeriodFormSource,
  ): Promise<{ id: string } | null>;
  /** True while a baseline inventory of the sprint (any squad) is not closed yet. */
  hasOpenBaseline(sprintId: number): Promise<boolean>;
  /** Saves the row. Must throw an error carrying `code` (e.g. "23505") on failure. */
  insertPeriod(row: NewPeriodRow): Promise<{ id: string }>;
  now(): Date;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

/**
 * Same shape as `ActionResult`, plus one extra failure: when a period is already
 * open for the sprint and team, `existingPeriodId` tells the form which period to link
 * to (AC4). Every value of this type is also a valid `ActionResult`.
 */
export type CreatePeriodResult =
  | ActionResult<{ id: string }>
  | { ok: false; message: string; existingPeriodId?: string };

export async function createPeriod(
  input: unknown,
  deps: CreatePeriodDeps,
): Promise<CreatePeriodResult> {
  try {
    // 1. Session, role and permission check before reading the input or period data.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate with the same schema the form uses (ADR-0007).
    const parsed = createPeriodFormSchema(deps.now).safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const { source, startsAt, endsAt } = parsed.data;

    // A peer import period (US 2.2.1) has no sprint or team, so the one-open-period rule
    // does not apply. The app never opens its assignments: the import does.
    if (source === "peer_import") {
      const { id } = await deps.insertPeriod({
        source,
        sprint_id: null,
        team_id: null,
        title: parsed.data.title,
        starts_at: toIsoString(startsAt),
        ends_at: toIsoString(endsAt),
        created_by: auth.userId,
      });
      return { ok: true, data: { id } };
    }

    // The schema keeps ids as text (form values); the database wants numbers.
    const sprintId = toId(parsed.data.sprintId);
    const teamId = toId(parsed.data.teamId);

    // 3. Inventory: only one per sprint and squad. A system period never waits: it
    // takes the next round, even while another evaluation is open.
    if (isInventorySource(source)) {
      const openPeriod = await deps.findOpenPeriod(sprintId, teamId, source);
      if (openPeriod) return periodConflict(source, openPeriod.id);
      // The end inventory asks the baseline's questions again, so the baseline is finished first.
      if (source === "end_inventory" && (await deps.hasOpenBaseline(sprintId))) {
        return { ok: false, message: MESSAGES.baselineOpen };
      }
    }

    // 4. Save. Form values are Turkey time; the database gets UTC ISO text.
    const row: NewPeriodRow = {
      source,
      sprint_id: sprintId,
      team_id: teamId,
      // Optional for a system period: the sprint wizard names it "Sprint 1 · Divizyon
      // Günlüğü" (042 EK 8). Left empty (old forms), the name comes from sprint and team.
      title: source === "system" && parsed.data.title !== "" ? parsed.data.title : null,
      starts_at: toIsoString(startsAt),
      ends_at: toIsoString(endsAt),
      ...assignmentColumns(parsed.data),
      created_by: auth.userId,
    };

    try {
      const { id } = await deps.insertPeriod(row);
      // 5. Success.
      return { ok: true, data: { id } };
    } catch (error) {
      // 6. Someone else opened an inventory for the same sprint and team between
      // step 3 and the insert; a unique index of the database stopped it.
      if (!isUniqueViolation(error)) throw error;
      return periodConflict(source, await findOpenPeriodId(sprintId, teamId, source, deps));
    }
  } catch (error) {
    // 7. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.unexpected };
  }
}

/** Assignment settings of the row. An inventory has self assignments only, opened by the import. */
export function assignmentColumns(
  values: Pick<PeriodFormValues, "source" | "relationGroups" | "peerCount">,
): { assignment_rater_types: RaterType[]; peer_count?: number } {
  if (isInventorySource(values.source)) return { assignment_rater_types: ["self"] };
  return {
    assignment_rater_types: relationGroupsToRaterTypes(values.relationGroups),
    peer_count: resolvePeerCountForSave(values.relationGroups, values.peerCount),
  };
}

export function periodConflict(
  source: PeriodFormSource,
  existingPeriodId: string | undefined,
): { ok: false; message: string; existingPeriodId?: string } {
  const message = isInventorySource(source) ? MESSAGES.inventoryConflict : MESSAGES.conflict;
  return existingPeriodId ? { ok: false, message, existingPeriodId } : { ok: false, message };
}

/** After a race the conflicting period's id is looked up again; it is a bonus, not required. */
async function findOpenPeriodId(
  sprintId: number,
  teamId: number,
  source: PeriodFormSource,
  deps: CreatePeriodDeps,
): Promise<string | undefined> {
  try {
    return (await deps.findOpenPeriod(sprintId, teamId, source))?.id;
  } catch (error) {
    deps.logError?.(error);
    return undefined;
  }
}

export function toId(value: string): number {
  // The schema has already checked this, so it should never throw.
  if (!isPositiveIntegerText(value)) {
    throw new Error(`Invalid id after validation: ${value}`);
  }
  return Number(value);
}

export function toIsoString(value: string): string {
  const date = parseIstanbulDateTime(value);
  // The schema has already rejected invalid dates, so this should never happen.
  if (!date) throw new Error(`Invalid date-time after validation: ${value}`);
  return date.toISOString();
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === UNIQUE_VIOLATION
  );
}
