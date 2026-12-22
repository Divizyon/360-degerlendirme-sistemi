// Loading the assignment list for a period (US 1.3.1 AC7).
// Pure business rules only: everything touching Supabase comes through `deps`.

import type { ActionResult } from "@/lib/action-result";
import {
  ALL_RATER_TYPES,
  isAnyRaterType,
  isRaterType,
  RATER_TYPES,
  type AllRaterType,
  type RaterType,
} from "@/lib/rater-types";
import {
  derivePeriodDisplayStatus,
  visibleAssignmentStatus,
  type DbPeriodStatus,
  type DbResultStatus,
  type PeriodDisplayStatus,
} from "@/lib/status-labels";
import type { Database } from "@/types/database";

import { calculateFormDurationMs } from "./form-duration";
import type { PeriodAuthorization } from "./period-access";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import {
  ASSIGNMENT_MESSAGES,
  formatSmallTeamPeerWarning,
} from "./period-messages";
import {
  DEFAULT_PEER_COUNT,
  needsSmallTeamPeerWarning,
  periodIdSchema,
  raterTypesToRelationGroups,
  type PeriodRelationGroup,
} from "./schemas";

export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export type PeriodAssignmentHeaderRow = {
  id: string;
  /** deg360.period_source; default assignments are generated only for "system" periods (US 2.2.1). */
  source: string;
  title: string | null;
  status: DbPeriodStatus;
  resultStatus: DbResultStatus;
  /** periods.ends_at: unfinished tasks show "Süresi geçti" after it (Tasarım Uyum 10 AC4). */
  endsAt?: string | null;
  teamId: number | null;
  teamName: string | null;
  sprintName: string | null;
  peerCount?: number;
  assignmentRaterTypes?: readonly RaterType[];
};

export type PeriodAssignmentSettingsSummary = {
  relationGroups: PeriodRelationGroup[];
  peerCount: number;
  isLocked: boolean;
  editHref: string | null;
};

export type RawPeriodAssignmentRow = {
  id: string;
  raterId: string | null;
  rateeId: string;
  /** Any `deg360.rater_type`, prototype relations included (task 031). */
  raterType: AllRaterType;
  status: DbAssignmentStatus;
  removedAt: string | null;
  /** When the rater first opened the form (assignments.first_opened_at). */
  firstOpenedAt: string | null;
  /** When the rater sent the form (assignments.completed_at). */
  completedAt: string | null;
};

/** The assignments columns the list reads (generated database types). */
export type PeriodAssignmentDbRow = Pick<
  Database["deg360"]["Tables"]["assignments"]["Row"],
  | "id"
  | "rater_id"
  | "ratee_id"
  | "rater_type"
  | "status"
  | "removed_at"
  | "first_opened_at"
  | "completed_at"
>;

/**
 * Maps an assignments row to the list's raw row (used by period-assignments-data.ts).
 * Prototype relations (progress survey, lead, technical lead; local database
 * only) are kept: the period page and the type page count and show them
 * (task 031). Only a value unknown to the code gives null; the caller drops it.
 * Pages with actions leave the prototype rows out with `includePrototypeRelations: false`.
 */
export function toRawPeriodAssignmentRow(
  row: PeriodAssignmentDbRow,
): RawPeriodAssignmentRow | null {
  const raterType = row.rater_type;
  if (!isAnyRaterType(raterType)) return null;
  return {
    id: row.id,
    raterId: row.rater_id,
    rateeId: row.ratee_id,
    raterType,
    status: row.status,
    removedAt: row.removed_at,
    firstOpenedAt: row.first_opened_at,
    completedAt: row.completed_at,
  };
}

export type UserNameRow = {
  id: string;
  name: string;
  surname: string;
};

export type PeriodAssignmentItem = {
  id: string;
  raterId: string | null;
  raterName: string;
  rateeId: string;
  rateeName: string;
  /** Any `deg360.rater_type`; prototype relations only when the loader includes them. */
  raterType: AllRaterType;
  status: DbAssignmentStatus;
  /**
   * The status shown in the table: an unfinished task past the period's end
   * time shows as `not_completed` ("Süresi geçti"); `status` keeps the DB value.
   */
  displayStatus: DbAssignmentStatus;
  /** Form filling time (US 3.4.6): only for sent forms, otherwise null. */
  durationMs: number | null;
};

export type PeriodPersonOption = {
  id: string;
  name: string;
};

export type PeriodAssignmentsPageData = {
  period: {
    id: string;
    title: string;
    status: DbPeriodStatus;
    displayStatus: PeriodDisplayStatus;
    teamName: string | null;
  };
  /** True only for a `"draft"` system period (import periods get their assignments from the import). */
  canGenerate: boolean;
  /** True only when the period is in `"draft"` status (US 1.3.3 AC1). */
  canAdd: boolean;
  /** True when the period is in `"draft"` or `"active"` status (US 1.3.3 AC4–AC5). */
  canRemove: boolean;
  /** Active program users selectable in the manual-add form (draft only). */
  people: PeriodPersonOption[];
  /** Active users holding the `program_ekibi` role (app `degerlendirme`) in `ortak.user_roles` (for program_team relations). */
  programTeamPeople: PeriodPersonOption[];
  /** Period-level assignment settings summary for system periods; null for import periods. */
  assignmentSettings: PeriodAssignmentSettingsSummary | null;
  /** AC4 warning when the team has <= 3 active members and peer evaluation is open. */
  smallTeamPeerWarning: string | null;
  selectedRelation: RaterType | null;
  totalCount: number;
  countsByRelation: Record<RaterType, number>;
  assignments: PeriodAssignmentItem[];
};

export interface LoadPeriodAssignmentsDeps {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize(): Promise<PeriodAuthorization>;
  getPeriod(periodId: string): Promise<PeriodAssignmentHeaderRow | null>;
  /** Lists active (`removed_at IS NULL`) assignments of the period. */
  listAssignments(periodId: string): Promise<readonly RawPeriodAssignmentRow[]>;
  /** Looks up display names from `ortak.users` for the given user ids. */
  listUsersByIds(userIds: readonly string[]): Promise<readonly UserNameRow[]>;
  /** Lists active program users (`ortak.users`, `is_active = true`) for manual addition in draft periods. */
  listActiveUsers?(): Promise<readonly UserNameRow[]>;
  /** Lists active user ids holding the `program_ekibi` role in `ortak.user_roles`. */
  listProgramTeamUserIds?(): Promise<readonly string[]>;
  /** Counts active `uye` members in `teamId` for the AC4 small-team warning. */
  countTeamMembers?(teamId: number): Promise<number>;
  /** Current time for the "Süresi geçti" rule; tests pass a fixed time. */
  now?(): Date;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export const MISSING_USER_NAME = "Bilinmeyen kişi";

const RATER_TYPE_ORDER = new Map<AllRaterType, number>(
  ALL_RATER_TYPES.map((type, index) => [type, index]),
);

export type LoadPeriodAssignmentsOptions = {
  /**
   * Keep the prototype relations (progress survey, lead, technical lead).
   * Default true: viewing and counting pages show them. The assignment
   * management page passes false: those tasks have no form and no actions.
   */
  includePrototypeRelations?: boolean;
};

/** Reads the `iliski` query parameter into a valid database `RaterType` or null. */
export function parseRelationFilter(value: unknown): RaterType | null {
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === "string" && isRaterType(first) ? first : null;
  }
  return typeof value === "string" && isRaterType(value) ? value : null;
}

export async function loadPeriodAssignments(
  periodId: unknown,
  relationFilter: unknown,
  deps: LoadPeriodAssignmentsDeps,
  options: LoadPeriodAssignmentsOptions = {},
): Promise<ActionResult<PeriodAssignmentsPageData>> {
  const includePrototypeRelations = options.includePrototypeRelations ?? true;
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate period id.
    const parsedId = periodIdSchema.safeParse(periodId);
    if (!parsedId.success) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }

    // 3. Load period.
    const period = await deps.getPeriod(parsedId.data);
    if (!period) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }

    // 4. Load assignments and exclude soft-removed rows (defense in depth).
    const rawAssignments = await deps.listAssignments(period.id);
    const activeAssignments = rawAssignments.filter(
      (row) => row.removedAt === null && (includePrototypeRelations || isRaterType(row.raterType)),
    );

    // 5. Count active assignments per relation before applying the filter.
    const countsByRelation = createEmptyCounts();
    for (const row of activeAssignments) {
      // The relation filter and its counts know the six database relations only.
      if (isRaterType(row.raterType)) countsByRelation[row.raterType] += 1;
    }

    const selectedRelation = parseRelationFilter(relationFilter);
    const filteredAssignments = selectedRelation
      ? activeAssignments.filter((row) => row.raterType === selectedRelation)
      : activeAssignments;

    const displayStatus = derivePeriodDisplayStatus(
      period.status,
      period.resultStatus,
    );
    const canAdd = displayStatus === "draft";
    const canRemove = displayStatus === "draft" || displayStatus === "active";

    // 6. Resolve user names for shown rows, draft picker lists, and team size for AC4 warning.
    const isSystemPeriod = period.source === "system";
    const relationGroups = isSystemPeriod
      ? raterTypesToRelationGroups(period.assignmentRaterTypes ?? RATER_TYPES)
      : [];
    const peerEnabled = relationGroups.includes("peer");
    const shouldCheckTeamSize =
      isSystemPeriod &&
      peerEnabled &&
      period.teamId !== null &&
      deps.countTeamMembers !== undefined;

    const userIds = collectUserIds(filteredAssignments);
    const [users, activeUsers, programTeamUserIds, teamMemberCount] =
      await Promise.all([
        userIds.length > 0 ? deps.listUsersByIds(userIds) : Promise.resolve([]),
        canAdd && deps.listActiveUsers
          ? deps.listActiveUsers()
          : Promise.resolve([]),
        canAdd && deps.listProgramTeamUserIds
          ? deps.listProgramTeamUserIds()
          : Promise.resolve([]),
        shouldCheckTeamSize && period.teamId !== null && deps.countTeamMembers
          ? deps.countTeamMembers(period.teamId)
          : Promise.resolve<number | null>(null),
      ]);
    const userNameById = new Map<string, string>(
      users.map((user) => [user.id, formatUserName(user)]),
    );

    const periodPeerCount = period.peerCount ?? DEFAULT_PEER_COUNT;
    const assignmentSettings: PeriodAssignmentSettingsSummary | null =
      isSystemPeriod
        ? {
            relationGroups,
            peerCount: periodPeerCount,
            isLocked: !canAdd,
            editHref: canAdd
              ? `${PERIOD_LIST_PATH}/${period.id}/duzenle`
              : null,
          }
        : null;

    const smallTeamPeerWarning =
      teamMemberCount !== null &&
      needsSmallTeamPeerWarning(teamMemberCount, peerEnabled, periodPeerCount)
        ? formatSmallTeamPeerWarning(teamMemberCount, periodPeerCount)
        : null;

    const people: PeriodPersonOption[] = activeUsers
      .map((user) => ({ id: user.id, name: formatUserName(user) }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));

    const programTeamIdSet = new Set(programTeamUserIds);
    const programTeamPeople = people.filter((person) =>
      programTeamIdSet.has(person.id),
    );

    const now = deps.now?.() ?? new Date();
    const assignments: PeriodAssignmentItem[] = filteredAssignments
      .map((row) => ({
        id: row.id,
        raterId: row.raterId,
        raterName:
          row.raterId === null
            ? "—"
            : (userNameById.get(row.raterId) ?? MISSING_USER_NAME),
        rateeId: row.rateeId,
        rateeName: userNameById.get(row.rateeId) ?? MISSING_USER_NAME,
        raterType: row.raterType,
        status: row.status,
        displayStatus: visibleAssignmentStatus(
          row.status,
          { status: period.status, endsAt: period.endsAt },
          now,
        ),
        durationMs:
          row.status === "completed"
            ? calculateFormDurationMs(row.firstOpenedAt, row.completedAt)
            : null,
      }))
      .sort(compareAssignments);

    return {
      ok: true,
      data: {
        period: {
          id: period.id,
          title: formatPeriodTitle(period),
          status: period.status,
          displayStatus,
          teamName: period.teamName,
        },
        canGenerate: canAdd && period.source === "system",
        canAdd,
        canRemove,
        people,
        programTeamPeople,
        assignmentSettings,
        smallTeamPeerWarning,
        selectedRelation,
        totalCount: activeAssignments.length,
        countsByRelation,
        assignments,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ASSIGNMENT_MESSAGES.loadFailed };
  }
}

function createEmptyCounts(): Record<RaterType, number> {
  return {
    self: 0,
    teammate: 0,
    mentor: 0,
    member_to_mentor: 0,
    program_team: 0,
    member_to_program_team: 0,
  };
}

function collectUserIds(rows: readonly RawPeriodAssignmentRow[]): string[] {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.raterId) ids.add(row.raterId);
    ids.add(row.rateeId);
  }
  return Array.from(ids);
}

function formatUserName(user: UserNameRow): string {
  const fullName = `${user.name} ${user.surname}`.trim();
  return fullName || MISSING_USER_NAME;
}

function formatPeriodTitle(period: PeriodAssignmentHeaderRow): string {
  const explicitTitle = period.title?.trim();
  if (explicitTitle) return explicitTitle;

  const parts = [period.sprintName?.trim(), period.teamName?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  if (parts.length > 0) return parts.join(" – ");
  return "Değerlendirme dönemi";
}

function compareAssignments(a: PeriodAssignmentItem, b: PeriodAssignmentItem): number {
  const orderA = RATER_TYPE_ORDER.get(a.raterType) ?? 99;
  const orderB = RATER_TYPE_ORDER.get(b.raterType) ?? 99;
  if (orderA !== orderB) return orderA - orderB;

  const raterDiff = a.raterName.localeCompare(b.raterName, "tr");
  if (raterDiff !== 0) return raterDiff;

  return a.rateeName.localeCompare(b.rateeName, "tr");
}
