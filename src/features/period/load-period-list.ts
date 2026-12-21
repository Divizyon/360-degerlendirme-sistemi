// Period list for the program team (US 1.1.2).
// Business rules only, no database access: Supabase comes in through `deps`
// (see period-list-data.ts), so the rules can be unit tested with fakes.

import type { ActionResult } from "@/lib/action-result";

import type { PeriodFormSource } from "./schemas";

import {
  toSprintOptions,
  toTeamOptions,
  type SelectOption,
  type SprintRow,
  type TeamRow,
} from "./load-period-form-options";
import type { PeriodAuthorization } from "./period-access";
import type { PeriodListFilters } from "./period-list-filters";
import { toPeriodListStatus, UNKNOWN_PERIOD_STATUS, type PeriodListStatus } from "./period-status";

/** A row of `deg360.periods` as read from the database. */
export type PeriodRow = {
  id: string;
  /** Null for periods imported from older records (`source <> 'system'`). */
  sprintId: number | null;
  teamId: number | null;
  title: string | null;
  startsAt: string;
  endsAt: string;
  originalEndsAt: string;
  source: PeriodFormSource;
  status: string;
  resultStatus: string;
};

/** One line of the list, ready to show. */
export type PeriodListItem = {
  id: string;
  /** Null for periods not tied to a sprint (inventories, imported peer reviews). */
  sprintId: number | null;
  sprintName: string;
  teamName: string;
  /** Null for periods without a team (e.g. imported ones); decides whether the period has a scope page. */
  teamId: number | null;
  startsAt: string;
  endsAt: string;
  originalEndsAt: string;
  /** Where the answers come from; decides which actions the row offers. */
  source: PeriodFormSource;
  /** "unknown" for database values that are not a valid combination (logged). */
  status: PeriodListStatus;
};

export type PeriodList = {
  periods: PeriodListItem[];
  /** Filters that matched existing options and were applied to the query. */
  appliedFilters: PeriodListFilters;
  /** For the filter selects. */
  sprints: SelectOption[];
  teams: SelectOption[];
  /** True when the signed-in user has `periods:update` permission (e.g. to extend an active period). */
  canUpdatePeriods: boolean;
  /**
   * periods:update: the "Dönemi kapat" button is shown for active periods (US 1.4.3).
   * Same check as canUpdatePeriods; kept as its own field so each button says what it needs.
   */
  canClosePeriods: boolean;
  /**
   * Assigned and completed (not removed) tasks per listed period, for the
   * "Ortalama katılım" card and the progress bar. Missing when not loaded.
   */
  participationByPeriodId?: Record<string, PeriodParticipation>;
};

export type PeriodParticipation = { assigned: number; completed: number };

/** Shown when a period has no sprint (and no title) or team, or the id is not in the list. */
export const MISSING_NAME = "—";

export const LIST_MESSAGES = {
  unexpected: "Dönemler yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export interface LoadPeriodListDeps {
  /** Checks session, active role, and `periods:read` permission (`lib/auth`). */
  authorize(): Promise<PeriodAuthorization>;
  /** Whether the signed-in user has `periods:update` permission (`lib/auth`). */
  canUpdatePeriods(): Promise<boolean>;
  /** Periods matching the filters; the filters are applied in the database. */
  listPeriods(filters: PeriodListFilters): Promise<PeriodRow[]>;
  listSprints(): Promise<SprintRow[]>;
  listTeams(): Promise<TeamRow[]>;
  /** Status of every not-removed task in these periods (optional; for participation numbers). */
  listAssignmentStatuses?(periodIds: string[]): Promise<{ periodId: string; status: string }[]>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function loadPeriodList(
  filters: PeriodListFilters,
  deps: LoadPeriodListDeps,
): Promise<ActionResult<PeriodList>> {
  try {
    // 1. Session, role and permission check before reading anything.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Read periods, option lists and update permission in parallel.
    // periods:update allows both extending (US 1.4.2) and closing (US 1.4.3) an active period.
    const [
      {
        periodRows,
        sprintRows,
        teamRows,
        sprintNames,
        teamNames,
        appliedFilters,
      },
      canUpdatePeriods,
    ] = await Promise.all([fetchLists(filters, deps), deps.canUpdatePeriods()]);

    const periods = [...periodRows]
      .sort(byStartsAtNewestFirst)
      .map((row): PeriodListItem => ({
        id: row.id,
        sprintId: row.sprintId,
        sprintName: sprintNameOf(sprintNames, row),
        teamName: nameOf(teamNames, row.teamId),
        teamId: row.teamId,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        originalEndsAt: row.originalEndsAt,
        source: row.source,
        status: listStatusOf(row, deps),
      }));

    const participationByPeriodId = await loadParticipation(periods, deps);

    return {
      ok: true,
      data: {
        ...(participationByPeriodId ? { participationByPeriodId } : {}),
        periods,
        appliedFilters,
        sprints: toSprintOptions(sprintRows),
        teams: toTeamOptions(teamRows),
        canUpdatePeriods,
        canClosePeriods: canUpdatePeriods,
      },
    };
  } catch (error) {
    // 3. Anything unexpected.
    deps.logError?.(error);
    return { ok: false, message: LIST_MESSAGES.unexpected };
  }
}

/**
 * Participation per period. A failure here only hides the numbers ("—"); the
 * list itself still shows, so the error is logged and not passed on.
 */
async function loadParticipation(
  periods: readonly PeriodListItem[],
  deps: LoadPeriodListDeps,
): Promise<Record<string, PeriodParticipation> | undefined> {
  if (!deps.listAssignmentStatuses || periods.length === 0) return undefined;
  try {
    const rows = await deps.listAssignmentStatuses(periods.map((period) => period.id));
    return countParticipation(rows);
  } catch (error) {
    deps.logError?.(error);
    return undefined;
  }
}

/** Assigned and completed task counts per period id. */
export function countParticipation(
  rows: readonly { periodId: string; status: string }[],
): Record<string, PeriodParticipation> {
  const result: Record<string, PeriodParticipation> = {};
  for (const row of rows) {
    const current = (result[row.periodId] ??= { assigned: 0, completed: 0 });
    current.assigned += 1;
    if (row.status === "completed") current.completed += 1;
  }
  return result;
}

async function fetchLists(
  filters: PeriodListFilters,
  deps: LoadPeriodListDeps,
) {
  if (filters.sprintId === undefined && filters.teamId === undefined) {
    // No sprint/team filter to validate: read all three in parallel to avoid
    // waiting an extra database round-trip on every default/status-only view.
    const appliedFilters: PeriodListFilters =
      filters.status !== undefined ? { status: filters.status } : {};
    const [periodRows, sprintRows, teamRows] = await Promise.all([
      deps.listPeriods(appliedFilters),
      deps.listSprints(),
      deps.listTeams(),
    ]);

    return {
      periodRows,
      sprintRows,
      teamRows,
      // Names are matched here instead of a cross-schema PostgREST embed.
      sprintNames: toNameMap(sprintRows),
      teamNames: toNameMap(teamRows),
      appliedFilters,
    };
  }

  // Read option lists first so unknown sprint/team filter ids are ignored
  // instead of returning an empty table while the filter select shows "Tümü".
  const [sprintRows, teamRows] = await Promise.all([
    deps.listSprints(),
    deps.listTeams(),
  ]);
  const sprintNames = toNameMap(sprintRows);
  const teamNames = toNameMap(teamRows);
  const appliedFilters = cleanFilters(filters, sprintNames, teamNames);
  const periodRows = await deps.listPeriods(appliedFilters);

  return {
    periodRows,
    sprintRows,
    teamRows,
    sprintNames,
    teamNames,
    appliedFilters,
  };
}

function toNameMap(
  rows: readonly { id: number; name: string }[],
): Map<number, string> {
  return new Map(rows.map((row) => [row.id, row.name]));
}

function cleanFilters(
  filters: PeriodListFilters,
  sprintNames: ReadonlyMap<number, string>,
  teamNames: ReadonlyMap<number, string>,
): PeriodListFilters {
  const cleaned: PeriodListFilters = {};
  if (filters.sprintId !== undefined && sprintNames.has(filters.sprintId)) {
    cleaned.sprintId = filters.sprintId;
  }
  if (filters.teamId !== undefined && teamNames.has(filters.teamId)) {
    cleaned.teamId = filters.teamId;
  }
  if (filters.status !== undefined) {
    cleaned.status = filters.status;
  }
  return cleaned;
}

function sprintNameOf(
  sprintNames: ReadonlyMap<number, string>,
  row: PeriodRow,
): string {
  if (row.sprintId !== null) return nameOf(sprintNames, row.sprintId);
  const title = row.title?.trim();
  return title ? title : MISSING_NAME;
}

function nameOf(names: ReadonlyMap<number, string>, id: number | null): string {
  return id === null ? MISSING_NAME : (names.get(id) ?? MISSING_NAME);
}

/**
 * A row whose status columns are not a valid combination (or not enum values)
 * is shown as "unknown" and logged with its id and values; the rest of the
 * list is shown as usual (Tech Lead decision).
 */
function listStatusOf(row: PeriodRow, deps: LoadPeriodListDeps): PeriodListStatus {
  const status = toPeriodListStatus(row.status, row.resultStatus);
  if (status === UNKNOWN_PERIOD_STATUS) {
    deps.logError?.(
      new Error(
        `Unexpected period status combination for period ${row.id}: ` +
          `status=${row.status}, result_status=${row.resultStatus}`,
      ),
    );
  }
  return status;
}

function byStartsAtNewestFirst(a: PeriodRow, b: PeriodRow): number {
  return Date.parse(b.startsAt) - Date.parse(a.startsAt);
}
