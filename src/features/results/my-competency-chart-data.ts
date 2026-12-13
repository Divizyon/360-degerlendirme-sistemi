// US 3.3.1 (T3.3.1-1) – data for the participant's competency chart.
// Pure: no React or database imports. The view comes already masked by
// load-my-results.ts, so a hidden peer score is never here; this file only
// makes sure no score is taken from a cell that is not "scored".

import { RELATIONS, type Relation } from "./calculate-results";
import type { MyPeriodResultView, MyRelationStatus } from "./load-my-results";

export type CompetencyChartRow = {
  competencyId: string;
  name: string;
  /** Score per relation; null unless the cell is scored (and a finite number). */
  scores: Record<Relation, number | null>;
  /** Why a score is missing; "scored" when there is one. */
  statuses: Record<Relation, MyRelationStatus>;
};

/**
 * One row per competency, in the view's order, with a score per relation.
 * Mentor and program team use the combined cell score only, never per rater.
 */
export function buildCompetencyChartData(view: MyPeriodResultView): CompetencyChartRow[] {
  return view.competencies.map((competency) => {
    const scores = {} as Record<Relation, number | null>;
    const statuses = {} as Record<Relation, MyRelationStatus>;

    for (const relation of RELATIONS) {
      const cell = competency.relations.find((item) => item.relation === relation);
      const score =
        cell?.status === "scored" && typeof cell.score === "number" && Number.isFinite(cell.score)
          ? cell.score
          : null;

      scores[relation] = score;
      statuses[relation] =
        score !== null
          ? "scored"
          : cell?.status === "insufficient_responses"
            ? "insufficient_responses"
            : "no_evaluation";
    }

    return { competencyId: competency.id, name: competency.name, scores, statuses };
  });
}
