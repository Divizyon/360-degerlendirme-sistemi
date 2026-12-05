// Creating a draft period (US 1.1.1).
// This file holds the business rules only. It does not talk to the database
// itself: everything that needs Supabase comes in through `deps`, so the rules
// can be unit tested with fakes. The real `deps` are built in `actions.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { parseIstanbulDateTime } from "./date-time";
import { createPeriodFormSchema, isPositiveIntegerText } from "./schemas";

/** Postgres error code for a unique constraint violation. */
export const UNIQUE_VIOLATION = "23505";

export const MESSAGES = {
  notSignedIn: "Bu işlem için giriş yapmalısınız.",
  forbidden: "Bu işlem için yetkiniz yok.",
  invalidForm: "Formdaki hataları düzeltin.",
  conflict: "Bu sprint ve ekip için zaten taslak veya açık bir dönem var.",
  unexpected: "Dönem oluşturulamadı. Lütfen tekrar deneyin.",
} as const;

/** The row sent to `deg360.periods`. `status` is left out: the database sets it to 'draft'. */
export type NewPeriodRow = {
  sprint_id: number;
  team_id: number;
  starts_at: string;
  ends_at: string;
  created_by: string;
};

export interface CreatePeriodDeps {
  /** Id of the signed-in user, or null when there is no session. */
  getUserId(): Promise<string | null>;
  /** Result of `ortak.has_permission('degerlendirme', 'periods', 'create')`. */
  canCreatePeriod(): Promise<boolean>;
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
    // 1. Session. 2. Permission. Both before reading the input or the database.
    const userId = await deps.getUserId();
    if (!userId) return { ok: false, message: MESSAGES.notSignedIn };

    if (!(await deps.canCreatePeriod())) {
      return { ok: false, message: MESSAGES.forbidden };
    }

    // 3. Validate with the same schema the form uses (ADR-0007).
    const parsed = createPeriodFormSchema(deps.now).safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    // The schema keeps ids as text (form values); the database wants numbers.
    const sprintId = toId(parsed.data.sprintId);
    const teamId = toId(parsed.data.teamId);
    const { startsAt, endsAt } = parsed.data;

    // 4. Only one draft or active period per sprint and team.
    const openPeriod = await deps.findOpenPeriod(sprintId, teamId);
    if (openPeriod) return conflict(openPeriod.id);

    // 5. Save. Form values are Turkey time; the database gets UTC ISO text.
    const row: NewPeriodRow = {
      sprint_id: sprintId,
      team_id: teamId,
      starts_at: toIsoString(startsAt),
      ends_at: toIsoString(endsAt),
      created_by: userId,
    };

    try {
      const { id } = await deps.insertPeriod(row);
      // 8. Success.
      return { ok: true, data: { id } };
    } catch (error) {
      // 6. Someone else opened a period for the same sprint and team between
      // step 4 and the insert; the unique index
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

function toId(value: string): number {
  // The schema has already checked this, so it should never throw.
  if (!isPositiveIntegerText(value)) {
    throw new Error(`Invalid id after validation: ${value}`);
  }
  return Number(value);
}

function toIsoString(value: string): string {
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
