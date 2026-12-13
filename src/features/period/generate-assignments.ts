// Generating default assignments for a draft period (US 1.3.1).
// Pure business rules only: everything touching Supabase comes through `deps`
// so all rules and edge cases can be unit-tested with fakes.

import type { ActionResult } from "@/lib/action-result";
import type { RaterType } from "@/lib/rater-types";
import type { Database } from "@/types/database";

import {
  assignmentSettingsFromPeriod,
  buildAssignments,
  toInsertAssignmentRows,
  type InsertAssignmentRow,
} from "./assignments";
import type { PeriodAuthorization } from "./period-access";
import { ASSIGNMENT_MESSAGES } from "./period-messages";
import {
  DEFAULT_PEER_COUNT,
  MAX_PEER_COUNT,
  MIN_PEER_COUNT,
  periodAssignmentConfigSchema,
  periodIdSchema,
} from "./schemas";

export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];

export type PeriodForAssignmentGeneration = {
  id: string;
  /** deg360.period_source; assignments are generated only for "system" periods (US 2.2.1). */
  source: string;
  status: DbPeriodStatus;
  teamId: number | null;
  peerCount: number;
  assignmentRaterTypes: readonly RaterType[];
};

export type SquadMemberRow = {
  userId: string;
  memberRole: string;
  leftOn: string | null;
};

export type GenerateAssignmentsData = {
  /** Number of newly inserted rows returned by `deg360.insert_assignments`. */
  created: number;
  /** Non-blocking notice when an open relation had no eligible users (e.g. no active program team). */
  warning?: string;
};

export interface GenerateAssignmentsDeps {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize(): Promise<PeriodAuthorization>;
  getPeriod(periodId: string): Promise<PeriodForAssignmentGeneration | null>;
  /** Active members (`left_on IS NULL`) of `teamId` from `ortak.squad_members`. */
  listSquadMembers(teamId: number): Promise<readonly SquadMemberRow[]>;
  /** Active user ids holding the `program_ekibi` role (`app_id = 'degerlendirme'`). */
  listProgramTeamUserIds?(): Promise<readonly string[]>;
  /** Calls `deg360.insert_assignments(p_period_id, p_rows)` and returns inserted row count. */
  insertAssignments(
    periodId: string,
    rows: readonly InsertAssignmentRow[],
  ): Promise<number>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function generatePeriodAssignments(
  periodId: unknown,
  deps: GenerateAssignmentsDeps,
): Promise<ActionResult<GenerateAssignmentsData>> {
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate period id.
    const parsedId = periodIdSchema.safeParse(periodId);
    if (!parsedId.success) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }

    // 3. Load period and check draft status and team link.
    const period = await deps.getPeriod(parsedId.data);
    if (!period) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }
    if (period.source !== "system") {
      return { ok: false, message: ASSIGNMENT_MESSAGES.importPeriod };
    }
    if (period.status !== "draft") {
      return { ok: false, message: ASSIGNMENT_MESSAGES.onlyDraftAllowed };
    }
    if (period.teamId === null) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.missingTeam };
    }

    const peerOpen = period.assignmentRaterTypes.includes("teammate");
    if (peerOpen && period.peerCount < MIN_PEER_COUNT) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.peerCountTooLow };
    }

    // 4. Read active squad members and mentor for period.team_id.
    const squadMembers = await deps.listSquadMembers(period.teamId);
    const activeMembers = squadMembers.filter((row) => row.leftOn === null);

    const teamKey = String(period.teamId);
    const members = activeMembers
      .filter((row) => row.memberRole === "uye")
      .map((row) => ({ id: row.userId, teamId: teamKey }));

    if (members.length === 0) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.noTeamMembers };
    }

    const mentorIds = activeMembers
      .filter((row) => row.memberRole === "mentor")
      .map((row) => row.userId)
      .sort(compareIds);

    // US 6.2.1: every active mentor of the team, not only the first one.
    const teamMentors = mentorIds.length > 0 ? { [teamKey]: mentorIds } : {};

    // 5. Build assignments from period config (assignment_rater_types + peer_count).
    const effectivePeerCount = peerOpen
      ? period.peerCount
      : period.peerCount >= MIN_PEER_COUNT && period.peerCount <= MAX_PEER_COUNT
        ? period.peerCount
        : DEFAULT_PEER_COUNT;
    const config = periodAssignmentConfigSchema.parse({
      assignmentRaterTypes: period.assignmentRaterTypes,
      peerCount: effectivePeerCount,
    });
    const settings = assignmentSettingsFromPeriod(
      config.assignmentRaterTypes,
      config.peerCount,
    );

    const needsProgramTeam =
      settings.directorateToMember || settings.memberToDirectorate;
    const programTeamIds =
      needsProgramTeam && deps.listProgramTeamUserIds
        ? await deps.listProgramTeamUserIds()
        : [];
    const warning =
      needsProgramTeam && programTeamIds.length === 0
        ? ASSIGNMENT_MESSAGES.noProgramTeamUsers
        : undefined;

    const generated = buildAssignments({
      periodId: period.id,
      members,
      teamMentors,
      programTeamIds,
      settings,
    });

    const rows = toInsertAssignmentRows(generated, period.teamId);
    if (rows.length === 0) {
      return { ok: true, data: warning ? { created: 0, warning } : { created: 0 } };
    }

    // 6. Save via RPC (skips duplicates and returns the inserted row count).
    const created = await deps.insertAssignments(period.id, rows);
    return {
      ok: true,
      data: warning ? { created, warning } : { created },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ASSIGNMENT_MESSAGES.generateFailed };
  }
}

function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
