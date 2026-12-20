// Person detail in the team detail "Atamalar" tab (Efe rev43): for one participant, per relation how
// many tasks they have, how many they finished, and whom they evaluate with the task status.
// Only task status is shown, never scores or answers (AGENTS.md §6: the program team may see rater
// identities). Pure functions; the rows come from rater-tasks-data.ts.
import { RATER_TYPES, type RaterType } from "@/lib/rater-types";
import { visibleAssignmentStatus, type DbAssignmentStatus, type DbPeriodStatus } from "@/lib/status-labels";

import type { ParticipantCompletionItem } from "./completion";
import type { SquadRole } from "./squad-roles";

/** One task of a rater: whom they evaluate, in which relation, and its status. */
export type RaterTask = {
  rateeId: string;
  rateeName: string;
  raterType: RaterType;
  status: DbAssignmentStatus;
};

/** Rater id → their tasks. Empty when the tasks could not be read (counts are still shown). */
export type RaterTasksByUser = Readonly<Record<string, readonly RaterTask[]>>;

export type PersonDetailRatee = {
  rateeId: string;
  rateeName: string;
  squadRole: SquadRole | null;
  /** Status as shown (an open task past the period end reads "Süresi geçti"). */
  status: DbAssignmentStatus;
};

export type PersonDetailRelation = {
  raterType: RaterType;
  label: string;
  assigned: number;
  completed: number;
  remaining: number;
  percent: number | null;
  /** Whom they evaluate in this relation; empty for "Öz" and when the tasks are unknown. */
  ratees: PersonDetailRatee[];
};

const STATUS_ORDER: Record<DbAssignmentStatus, number> = { not_completed: 0, pending: 1, draft: 2, completed: 3 };

/**
 * Relations of one person, in RATER_TYPES order. Counts come from the completion data (same numbers
 * as the table); the ratee list comes from the person's tasks: open ones first, then by name.
 */
export function personDetailRelations(
  person: Pick<ParticipantCompletionItem, "userId" | "byRaterType">,
  tasks: readonly RaterTask[],
  squadRoles: Readonly<Record<string, SquadRole>>,
  period: { status: DbPeriodStatus; endsAt?: string | null },
  now: Date = new Date(),
): PersonDetailRelation[] {
  return RATER_TYPES.flatMap((raterType) => {
    const item = person.byRaterType.find((entry) => entry.raterType === raterType);
    if (!item || item.total === 0) return [];
    const ratees =
      raterType === "self"
        ? []
        : tasks
            .filter((task) => task.raterType === raterType)
            .map((task) => ({
              rateeId: task.rateeId,
              rateeName: task.rateeName,
              squadRole: squadRoles[task.rateeId] ?? null,
              status: visibleAssignmentStatus(task.status, { status: period.status, endsAt: period.endsAt }, now),
            }))
            .toSorted(
              (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.rateeName.localeCompare(b.rateeName, "tr"),
            );
    return [
      {
        raterType,
        label: item.label,
        assigned: item.total,
        completed: item.completed,
        remaining: Math.max(0, item.total - item.completed),
        percent: Math.round((item.completed / item.total) * 100),
        ratees,
      },
    ];
  });
}

/** Groups task rows by rater; rows with an unknown relation or without a rater are left out. */
export function groupRaterTasks(
  rows: readonly { raterId: string | null; rateeId: string; raterType: string; status: DbAssignmentStatus }[],
  names: Readonly<Record<string, string>>,
): Record<string, RaterTask[]> {
  const byRater: Record<string, RaterTask[]> = {};
  for (const row of rows) {
    if (!row.raterId || !(RATER_TYPES as readonly string[]).includes(row.raterType)) continue;
    (byRater[row.raterId] ??= []).push({
      rateeId: row.rateeId,
      rateeName: names[row.rateeId] ?? "Bilinmeyen kişi",
      raterType: row.raterType as RaterType,
      status: row.status,
    });
  }
  return byRater;
}
