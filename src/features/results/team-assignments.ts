// "Atamalar" tab of the team detail page (Efe rev39): one row per participant of the team
// (rev40: mentors and program team members, who also have tasks in the team, are left out).
// Pure functions over ParticipantCompletionItem (completion.ts); no new queries.

import type { ParticipantCompletionItem } from "./completion";
import type { SquadRole } from "./squad-roles";

/** Who the person is, read from their tasks (same rule as the participant count: a self task = participant). */
export type AssignmentPersonRole = "participant" | "mentor" | "program_team";

export function assignmentPersonRole(person: Pick<ParticipantCompletionItem, "byRaterType">): AssignmentPersonRole {
  const types = new Set(person.byRaterType.map((item) => item.raterType));
  if (types.has("self")) return "participant";
  if (types.has("mentor")) return "mentor";
  if (types.has("program_team")) return "program_team";
  return "participant";
}

export type AssignmentStatusFilter = "all" | "done" | "pending";

export const ASSIGNMENT_STATUS_FILTER_LABELS: Record<AssignmentStatusFilter, string> = {
  all: "Tümü",
  done: "Bitirenler",
  pending: "Bekleyenler",
};

export type AssignmentPersonRow = {
  userId: string;
  userName: string;
  /** Role in the squad (rev41); null when unknown or not in the database. */
  squadRole: SquadRole | null;
  assigned: number;
  completed: number;
  remaining: number;
  /** Whole percent; null without tasks. */
  percent: number | null;
};

/** Participants only (Efe rev40), with their squad role when known (rev41). */
export function toAssignmentRows(
  people: readonly ParticipantCompletionItem[],
  squadRoles: Readonly<Record<string, SquadRole>> = {},
): AssignmentPersonRow[] {
  return people
    .filter((person) => assignmentPersonRole(person) === "participant")
    .map((person) => ({
      userId: person.userId,
      userName: person.userName,
      squadRole: squadRoles[person.userId] ?? null,
      assigned: person.total,
      completed: person.completed,
      remaining: Math.max(0, person.total - person.completed),
      percent: person.total > 0 ? Math.round((person.completed / person.total) * 100) : null,
    }));
}

/**
 * Role and status filters, then a fixed order (Efe rev46): least progress first, ties by name.
 * People without tasks come first.
 */
export function filterAssignmentRows(
  rows: readonly AssignmentPersonRow[],
  { status, squadRole = null }: { status: AssignmentStatusFilter; squadRole?: SquadRole | null },
): AssignmentPersonRow[] {
  const filtered = rows.filter((row) => {
    if (squadRole && row.squadRole !== squadRole) return false;
    if (status === "done") return row.assigned > 0 && row.remaining === 0;
    if (status === "pending") return row.remaining > 0;
    return true;
  });
  const byName = (a: AssignmentPersonRow, b: AssignmentPersonRow) => a.userName.localeCompare(b.userName, "tr");
  const progress = (row: AssignmentPersonRow) => row.percent ?? -1;
  return filtered.toSorted((a, b) => progress(a) - progress(b) || byName(a, b));
}

/** Roles that occur in the rows, in SQUAD_ROLES order; empty when no role is known (filter hidden). */
export function squadRolesIn(rows: readonly AssignmentPersonRow[], order: readonly SquadRole[]): SquadRole[] {
  const present = new Set(rows.map((row) => row.squadRole));
  return order.filter((role) => present.has(role));
}
