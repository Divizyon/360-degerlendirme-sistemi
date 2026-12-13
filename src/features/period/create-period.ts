// Creating a draft period (US 1.1.1).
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
  isPositiveIntegerText,
  relationGroupsToRaterTypes,
  resolvePeerCountForSave,
  type PeriodFormSource,
} from "./schemas";

export { MESSAGES };

/** Postgres error code for a unique constraint violation. */
export const UNIQUE_VIOLATION = "23505";

/**
 * The row sent to `deg360.periods`. `status` is left out: the database sets it to 'draft'.
 * A system period has a sprint and a team; an import period (US 2.2.1) has a title instead.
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
  /** A draft or active period of the same sprint and team, if there is one. */
  findOpenPeriod(sprintId: number, teamId: number): Promise<{ id: string } | null>;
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

    const { startsAt, endsAt } = parsed.data;

    // An import period (US 2.2.1) has no sprint or team, so the one-open-period rule
    // does not apply. The app never opens its assignments: the import does.
    if (parsed.data.source !== "system") {
      const { id } = await deps.insertPeriod({
        source: parsed.data.source,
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

    // 3. Only one draft or active period per sprint and team.
    const openPeriod = await deps.findOpenPeriod(sprintId, teamId);
    if (openPeriod) return conflict(openPeriod.id);

    // 4. Save. Form values are Turkey time; the database gets UTC ISO text.
    const row: NewPeriodRow = {
      source: "system",
      sprint_id: sprintId,
      team_id: teamId,
      title: null,
      starts_at: toIsoString(startsAt),
      ends_at: toIsoString(endsAt),
      assignment_rater_types: relationGroupsToRaterTypes(parsed.data.relationGroups),
      peer_count: resolvePeerCountForSave(parsed.data.relationGroups, parsed.data.peerCount),
      created_by: auth.userId,
    };

    try {
      const { id } = await deps.insertPeriod(row);
      // 5. Success.
      return { ok: true, data: { id } };
    } catch (error) {
      // 6. Someone else opened a period for the same sprint and team between
      // step 3 and the insert; the unique index
      // `periods_one_open_per_sprint_team` stopped it.
      if (!isUniqueViolation(error)) throw error;
      return conflict(await findOpenPeriodId(sprintId, teamId, deps));
    }
  } catch (error) {
    // 7. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.unexpected };
  }
}

function conflict(existingPeriodId: string | undefined): CreatePeriodResult {
  return existingPeriodId
    ? { ok: false, message: MESSAGES.conflict, existingPeriodId }
    : { ok: false, message: MESSAGES.conflict };
}

/** After a race the conflicting period's id is looked up again; it is a bonus, not required. */
async function findOpenPeriodId(
  sprintId: number,
  teamId: number,
  deps: CreatePeriodDeps,
): Promise<string | undefined> {
  try {
    return (await deps.findOpenPeriod(sprintId, teamId))?.id;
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
