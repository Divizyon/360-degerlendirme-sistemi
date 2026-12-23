// Extra summaries for the progress page in the prototype layout ("Değerlendirme takibi"):
// completion per relation (donut) and the people who still have open tasks.
// Pure functions over data the page already loads (completion.ts); no new queries.

import { RATER_TYPES, RATER_TYPE_LABELS, type RaterType } from "@/lib/rater-types";
import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";

import {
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

/** Chart colour per relation (lib/ui-kit/chart-colors.ts). */
export const RATER_TYPE_CHART_COLORS: Record<RaterType, string> = RATER_COLORS;
