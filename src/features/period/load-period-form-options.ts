// Sprint and team lists for the period form (US 1.1.1).
// Business rules only, no database access: Supabase comes in through `deps`
// (see period-form-options.ts), so the rules can be unit tested with fakes.

import type { ActionResult } from "@/lib/action-result";

import type { PeriodAuthorization } from "./period-access";

export type SelectOption = {
  id: string;
  name: string;
};

export type TeamSelectOption = SelectOption & {
  memberCount?: number;
};

export type PeriodFormOptions = {
  sprints: SelectOption[];
  teams: TeamSelectOption[];
};

/** A row of `ortak.sprints`. `startsOn` is a date as "YYYY-MM-DD", or null. */
export type SprintRow = { id: number; name: string; startsOn: string | null };

/** A row of `ortak.squads`. */
export type TeamRow = { id: number; name: string };

export const OPTIONS_MESSAGES = {
  unexpected: "Sprint ve ekip listesi yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export interface LoadPeriodFormOptionsDeps {
  /** Checks session, active role, and `periods:create` permission (`lib/auth`). */
  authorize(): Promise<PeriodAuthorization>;
  listSprints(): Promise<SprintRow[]>;
  listTeams(): Promise<TeamRow[]>;
  /** Active `uye` member counts per squad id for the AC4 small-team warning. */
  listTeamMemberCounts?(): Promise<Readonly<Record<number, number>>>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function loadPeriodFormOptions(
  deps: LoadPeriodFormOptionsDeps,
): Promise<ActionResult<PeriodFormOptions>> {
  try {
    // 1. Session, role and permission check before reading any list.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Read both lists. The order is set here, not left to the database:
    // newest sprint first, teams alphabetically by Turkish rules.
    // (see toSprintOptions / toTeamOptions)
    const [sprintRows, teamRows, memberCounts] = await Promise.all([
      deps.listSprints(),
      deps.listTeams(),
      deps.listTeamMemberCounts ? deps.listTeamMemberCounts() : Promise.resolve(undefined),
    ]);

    return {
      ok: true,
      data: {
        sprints: toSprintOptions(sprintRows),
        teams: toTeamOptions(teamRows, memberCounts),
      },
    };
  } catch (error) {
    // 3. Anything unexpected: log the details, show a generic message.
    deps.logError?.(error);
    return { ok: false, message: OPTIONS_MESSAGES.unexpected };
  }
}

/** Sprint options, newest start date first. Also used by the period list filters. */
export function toSprintOptions(rows: SprintRow[]): SelectOption[] {
  return [...rows].sort(byStartsOnNewestFirst).map(toOption);
}

/** Team options, alphabetical by Turkish rules. Also used by the period list filters. */
export function toTeamOptions(
  rows: TeamRow[],
  memberCounts?: Readonly<Record<number, number>>,
): TeamSelectOption[] {
  return [...rows].sort(byName).map((row) =>
    memberCounts === undefined
      ? toOption(row)
      : { ...toOption(row), memberCount: memberCounts[row.id] ?? 0 },
  );
}

// <select> values are text; the schema turns them back into numbers on save.
function toOption(row: { id: number; name: string }): SelectOption {
  return { id: String(row.id), name: row.name };
}

/** Newest start date first; sprints without a start date go last. */
function byStartsOnNewestFirst(a: SprintRow, b: SprintRow): number {
  if (a.startsOn === b.startsOn) return 0;
  if (a.startsOn === null) return 1;
  if (b.startsOn === null) return -1;
  // "YYYY-MM-DD" text sorts the same way as the dates it holds.
  return a.startsOn < b.startsOn ? 1 : -1;
}

function byName(a: TeamRow, b: TeamRow): number {
  return a.name.localeCompare(b.name, "tr");
}
