// Extra summaries for the progress page in the prototype layout ("Değerlendirme takibi"):
// completion per relation (donut) and the people who still have open tasks.
// Pure functions over data the page already loads (completion.ts); no new queries.

import { RATER_TYPES, RATER_TYPE_LABELS, type RaterType } from "@/lib/rater-types";

import {
  hasUnsubmittedParticipantTasks,
  type ParticipantTeamGroup,
  type RaterTypeCompletion,
} from "./completion";

/**
 * Completed / assigned tasks per relation, summed over every listed person, in
 * `RATER_TYPES` order. Relations without tasks are left out. Tasks without a
 * rater are not in the person list, so they are not counted here either.
 */
export function sumCompletionByRaterType(
  groups: readonly ParticipantTeamGroup[],
): RaterTypeCompletion[] {
  const totals = new Map<RaterType, { completed: number; total: number }>();
  for (const group of groups) {
    for (const participant of group.participants) {
      for (const item of participant.byRaterType) {
        const current = totals.get(item.raterType) ?? { completed: 0, total: 0 };
        current.completed += item.completed;
        current.total += item.total;
        totals.set(item.raterType, current);
      }
    }
  }

  return RATER_TYPES.flatMap((raterType) => {
    const counts = totals.get(raterType);
    if (!counts || counts.total === 0) return [];
    return [{ raterType, label: RATER_TYPE_LABELS[raterType], ...counts }];
  });
}

export type PendingPerson = {
  userId: string;
  userName: string;
  teamName: string;
  /** Unsubmitted tasks of the person. */
  remaining: number;
  /** True when an unsubmitted task is the person's own (a reminder can go out, US 8.2.1). */
  canRemind: boolean;
};

/**
 * People with at least one unsubmitted task, most open tasks first (then by
 * name, Turkish order). At most `limit` people.
 */
export function listPendingPeople(
  groups: readonly ParticipantTeamGroup[],
  limit = 5,
): PendingPerson[] {
  const people: PendingPerson[] = [];
  for (const group of groups) {
    for (const participant of group.participants) {
      const remaining = participant.total - participant.completed;
      if (remaining > 0) {
        people.push({
          userId: participant.userId,
          userName: participant.userName,
          teamName: group.teamName,
          remaining,
          canRemind: hasUnsubmittedParticipantTasks(participant),
        });
      }
    }
  }
  people.sort(
    (a, b) => b.remaining - a.remaining || a.userName.localeCompare(b.userName, "tr"),
  );
  return people.slice(0, Math.max(0, limit));
}

/** Chart colour per relation, from the chart tokens (lighter shade for the reverse relation). */
export const RATER_TYPE_CHART_COLORS: Record<RaterType, string> = {
  self: "var(--chart-self)",
  teammate: "var(--chart-peer)",
  mentor: "var(--chart-mentor)",
  member_to_mentor: "color-mix(in srgb, var(--chart-mentor) 50%, var(--bg-page))",
  program_team: "var(--chart-lead)",
  member_to_program_team: "color-mix(in srgb, var(--chart-lead) 50%, var(--bg-page))",
};
