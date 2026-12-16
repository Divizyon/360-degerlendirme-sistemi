import {
  ASSIGNMENT_RELATION_TO_RATER_TYPE,
  type RaterType,
} from "@/lib/rater-types";

import {
  assignmentSettingsSchema,
  type AssignmentSettings,
  type AssignmentSettingsInput,
} from "./schemas";

// Relation between evaluator and evaluatee. Single source of truth for the
// whole period feature; add new relations here.
export const ASSIGNMENT_RELATIONS = [
  "self",
  "peer",
  "mentor_to_member",
  "member_to_mentor",
  "directorate_to_member",
  "member_to_directorate",
] as const;

export type AssignmentRelation = (typeof ASSIGNMENT_RELATIONS)[number];

export type AssignmentMember = {
  id: string;
  teamId: string;
};

// teamId → ids of the team's mentors (US 6.2.1: a team can have more than one).
// A team without a mentor is missing or has an empty list.
export type TeamMentors = Readonly<Record<string, readonly string[]>>;

export type Assignment = {
  periodId: string;
  evaluatorId: string;
  evaluateeId: string;
  relation: AssignmentRelation;
};

export type BuildAssignmentsInput = {
  periodId: string;
  members: readonly AssignmentMember[];
  teamMentors: TeamMentors;
  programTeamIds?: readonly string[];
  settings?: AssignmentSettingsInput;
};

/**
 * Builds the default evaluation assignments for a period (US 1.3.1).
 * Pure function: no database access. Throws a ZodError if settings are invalid
 * and an Error if a member id appears more than once.
 *
 * - self: every member evaluates themself.
 * - peer: in a team of 5 or fewer, everyone evaluates everyone else, whatever
 *   peerCount is (AC3). In a larger team, members are sorted by id and
 *   member i evaluates the next peerCount members (wrapping around), so everyone
 *   gives and receives peerCount. If peerCount >= team size - 1, everyone
 *   evaluates everyone else.
 * - mentor_to_member / member_to_mentor: for every mentor of the team (in id
 *   order), with every team member; skipped if the team has no mentor (US 6.2.1).
 * - directorate_to_member / member_to_directorate: every active program team
 *   user with every team member (bidirectional, AC2).
 * - Closed relations produce nothing. The same (evaluator, evaluatee, relation)
 *   is never produced twice. Nobody evaluates themself except in self relation.
 */
export function buildAssignments({
  periodId,
  members,
  teamMentors,
  programTeamIds = [],
  settings,
}: BuildAssignmentsInput): Assignment[] {
  const config = assignmentSettingsSchema.parse(settings ?? {});

  const assignments: Assignment[] = [];
  const seen = new Set<string>();

  const add = (
    evaluatorId: string,
    evaluateeId: string,
    relation: AssignmentRelation,
  ) => {
    if (relation !== "self" && evaluatorId === evaluateeId) return;
    const key = JSON.stringify([evaluatorId, evaluateeId, relation]);
    if (seen.has(key)) return;
    seen.add(key);
    assignments.push({ periodId, evaluatorId, evaluateeId, relation });
  };

  const teams = groupMemberIdsByTeam(members);
  const uniqueProgramTeamIds = [...new Set(programTeamIds)].sort(compareIds);

  for (const [teamId, memberIds] of teams) {
    if (config.self) {
      for (const id of memberIds) add(id, id, "self");
    }

    if (config.peer) {
      for (const [evaluatorId, evaluateeId] of peerPairs(
        memberIds,
        config.peerCount,
      )) {
        add(evaluatorId, evaluateeId, "peer");
      }
    }

    // Same order as before for one mentor; `seen` drops a mentor listed twice.
    const mentorIds = [...new Set(teamMentors[teamId] ?? [])].filter(Boolean).sort(compareIds);
    for (const mentorId of mentorIds) {
      for (const id of memberIds) {
        if (config.mentorToMember) add(mentorId, id, "mentor_to_member");
        if (config.memberToMentor) add(id, mentorId, "member_to_mentor");
      }
    }

    if (config.directorateToMember || config.memberToDirectorate) {
      for (const programTeamId of uniqueProgramTeamIds) {
        for (const memberId of memberIds) {
          if (config.directorateToMember) {
            add(programTeamId, memberId, "directorate_to_member");
          }
          if (config.memberToDirectorate) {
            add(memberId, programTeamId, "member_to_directorate");
          }
        }
      }
    }
  }

  return assignments;
}

// Groups member ids by team, each team sorted by id. Throws if a member id is
// repeated: a duplicate would break equal peer counts and usually means bad input.
function groupMemberIdsByTeam(
  members: readonly AssignmentMember[],
): Map<string, string[]> {
  const teams = new Map<string, string[]>();
  const placed = new Set<string>();

  for (const { id, teamId } of members) {
    if (placed.has(id)) {
      throw new Error(
        `Üye listesinde aynı kişi birden fazla kez geçiyor (id: ${id}). Her üye yalnızca bir kez ve tek ekiple verilmelidir.`,
      );
    }
    placed.add(id);
    const team = teams.get(teamId);
    if (team) team.push(id);
    else teams.set(teamId, [id]);
  }

  for (const ids of teams.values()) ids.sort(compareIds);
  return teams;
}

// Teams this size or smaller always use all-to-all peer evaluation (DEG-1.12 AC3).
export const ALL_PEERS_MAX_TEAM_SIZE = 5;

// [evaluatorId, evaluateeId] pairs for one team. memberIds must be sorted.
function peerPairs(
  memberIds: readonly string[],
  peerCount: number,
): [string, string][] {
  const size = memberIds.length;
  const pairs: [string, string][] = [];

  if (size <= ALL_PEERS_MAX_TEAM_SIZE || peerCount >= size - 1) {
    for (const evaluator of memberIds) {
      for (const evaluatee of memberIds) {
        if (evaluator !== evaluatee) pairs.push([evaluator, evaluatee]);
      }
    }
    return pairs;
  }

  for (let i = 0; i < size; i++) {
    for (let step = 1; step <= peerCount; step++) {
      pairs.push([memberIds[i], memberIds[(i + step) % size]]);
    }
  }
  return pairs;
}

// Locale-independent ordering so the result is the same on every machine.
function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Row format expected by `deg360.insert_assignments(p_period_id, p_rows)`. */
export type InsertAssignmentRow = {
  rater_id: string;
  ratee_id: string;
  rater_type: RaterType;
  rater_team_id: number;
  ratee_team_id: number;
};

/**
 * Converts `deg360.periods.assignment_rater_types` and `periods.peer_count`
 * into the validated settings used by `buildAssignments`.
 */
export function assignmentSettingsFromPeriod(
  assignmentRaterTypes: readonly RaterType[],
  peerCount: number,
): AssignmentSettings {
  const open = new Set<RaterType>(assignmentRaterTypes);
  return assignmentSettingsSchema.parse({
    self: open.has("self"),
    peer: open.has("teammate"),
    mentorToMember: open.has("mentor"),
    memberToMentor: open.has("member_to_mentor"),
    directorateToMember: open.has("program_team"),
    memberToDirectorate: open.has("member_to_program_team"),
    peerCount,
  });
}

/**
 * Maps generated assignments into `deg360.insert_assignments` RPC payload rows.
 */
export function toInsertAssignmentRows(
  assignments: readonly Assignment[],
  teamId: number,
): InsertAssignmentRow[] {
  return assignments.map((assignment) => ({
    rater_id: assignment.evaluatorId,
    ratee_id: assignment.evaluateeId,
    rater_type: ASSIGNMENT_RELATION_TO_RATER_TYPE[assignment.relation],
    rater_team_id: teamId,
    ratee_team_id: teamId,
  }));
}
