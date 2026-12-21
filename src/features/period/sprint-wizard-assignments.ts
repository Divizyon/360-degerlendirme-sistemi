// Sprint wizard, step 3 "Atamalar" (042 EK 2, task 043): estimated assignment
// counts per selected sprint and evaluation type. Pure: no database access.
//
// The rules follow the assignments the system builds for one squad period
// (checked against the local Sprint 3 squad periods, 608 assignments):
// - progress survey and self: one per participant (n).
// - peer: n × peerCount; a squad of 5 or fewer (or peerCount ≥ n − 1) is
//   all-to-all, n × (n − 1), as in buildAssignments (assignments.ts).
// - lead: every squad lead with every participant who is not a lead, both
//   directions: 2 × leads × (n − leads). Leads are counted in n.
// - technical: the technical leader with everyone, both directions: 2 × n.
// - mentor: every mentor of the squad with everyone, both directions: 2 × n × mentors.
//
// A sprint has several squads, and the peer and lead rules are per squad, so a
// sprint should be given with its `squads`; without them the sprint's own
// numbers are counted as one squad.

import { ALL_PEERS_MAX_TEAM_SIZE } from "./assignments";
import { EVALUATION_TYPES, type EvaluationTypeKey } from "./evaluation-types";

/** Choices of the "Akran" segment (2 | 3 | 4). */
export const SPRINT_WIZARD_PEER_COUNTS = [2, 3, 4] as const;
export type SprintWizardPeerCount = (typeof SPRINT_WIZARD_PEER_COUNTS)[number];

/** Default of the segment: the period default (schemas.ts DEFAULT_PEER_COUNT is 4). */
export const DEFAULT_SPRINT_WIZARD_PEER_COUNT: SprintWizardPeerCount = 4;

/** Head counts of one squad (one squad period of the sprint). */
export type SprintWizardSquadCounts = {
  /** Participants of the squad, leads included. */
  participantCount: number;
  /** Squad leads (tech leads) among the participants. */
  leadCount: number;
  /** Mentors of the squad. */
  mentorCount: number;
};

/** One selected sprint. */
export type SprintWizardSprint = SprintWizardSquadCounts & {
  id: number;
  name: string;
  /** The sprint's squads; when given, the counts are summed over these. */
  squads?: readonly SprintWizardSquadCounts[];
};

export type SprintWizardTypeCounts = Partial<Record<EvaluationTypeKey, number>>;

export type SprintWizardAssignmentRow = {
  sprintId: number;
  sprintName: string;
  /** Only the selected types have a value. */
  counts: SprintWizardTypeCounts;
  total: number;
};

export type SprintWizardAssignmentEstimate = {
  /** Selected types in display order (EVALUATION_TYPES), without duplicates. */
  types: EvaluationTypeKey[];
  rows: SprintWizardAssignmentRow[];
  /** Sum of each selected type over all sprints. */
  totalsByType: SprintWizardTypeCounts;
  grandTotal: number;
};

/** Rule text on the right of each row (042 EK 2). Peer shows the segment instead. */
export const ASSIGNMENT_RULE_TEXTS: Readonly<Record<EvaluationTypeKey, string>> = {
  progress_survey: "Her katılımcı bir kez",
  self: "Her katılımcı bir kez",
  teammate: "Kişi başına ekip arkadaşı",
  lead: "Tech Lead ile ekip üyeleri, iki yönlü",
  technical: "Teknik liderlik ile herkes, iki yönlü",
  mentor: "Sprint mentoru ile herkes, iki yönlü",
};

function wholeCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Estimated peer assignments of one squad (same rule as buildAssignments). */
export function estimatePeerCount(participantCount: number, peerCount: number): number {
  const n = wholeCount(participantCount);
  const peers = wholeCount(peerCount);
  if (n < 2) return 0;
  if (n <= ALL_PEERS_MAX_TEAM_SIZE || peers >= n - 1) return n * (n - 1);
  return n * peers;
}

/** Estimated assignments of one type in one squad. */
export function estimateSquadTypeCount(
  key: EvaluationTypeKey,
  squad: SprintWizardSquadCounts,
  peerCount: number,
): number {
  const n = wholeCount(squad.participantCount);
  switch (key) {
    case "progress_survey":
    case "self":
      return n;
    case "teammate":
      return estimatePeerCount(n, peerCount);
    case "lead": {
      const leads = Math.min(wholeCount(squad.leadCount), n);
      return 2 * leads * (n - leads);
    }
    case "technical":
      return 2 * n;
    case "mentor":
      return 2 * n * wholeCount(squad.mentorCount);
  }
}

/** Selected keys in display order; unknown and repeated keys are dropped. */
export function orderSelectedTypes(types: readonly string[]): EvaluationTypeKey[] {
  return EVALUATION_TYPES.map((type) => type.key).filter((key) => types.includes(key));
}

function squadsOf(sprint: SprintWizardSprint): readonly SprintWizardSquadCounts[] {
  return sprint.squads && sprint.squads.length > 0 ? sprint.squads : [sprint];
}

/** Table and totals of the "Atamalar" step (and "N değerlendirme oluşacak"). */
export function estimateSprintAssignments({
  sprints,
  types,
  peerCount,
}: {
  sprints: readonly SprintWizardSprint[];
  types: readonly string[];
  peerCount: number;
}): SprintWizardAssignmentEstimate {
  const selected = orderSelectedTypes(types);
  const totalsByType: SprintWizardTypeCounts = Object.fromEntries(selected.map((key) => [key, 0]));

  const rows = sprints.map((sprint): SprintWizardAssignmentRow => {
    const counts: SprintWizardTypeCounts = {};
    let total = 0;
    for (const key of selected) {
      const count = squadsOf(sprint).reduce(
        (sum, squad) => sum + estimateSquadTypeCount(key, squad, peerCount),
        0,
      );
      counts[key] = count;
      totalsByType[key] = (totalsByType[key] ?? 0) + count;
      total += count;
    }
    return { sprintId: sprint.id, sprintName: sprint.name, counts, total };
  });

  return {
    types: selected,
    rows,
    totalsByType,
    grandTotal: rows.reduce((sum, row) => sum + row.total, 0),
  };
}
