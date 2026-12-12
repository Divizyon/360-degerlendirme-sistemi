// US 3.3.5 (T3.3.5-1) – the participant's competency scores across up to five
// of their own published periods, for one relation. Pure: no React or database
// imports. The periods come already loaded and masked by load-my-results.ts, so
// nothing here can show more than the single period pages do (AC5: own history
// only). The difference rule is the one of US 3.3.4 (compare-my-periods.ts).

import type { Relation } from "./calculate-results";
import { compareCells, COMPARISON_REASONS } from "./compare-my-periods";
import type { MyPeriodResultView, MyRelationCell, MyRelationStatus } from "./load-my-results";

/** At most this many periods are compared at once (one chart colour each). */
export const MAX_PROGRESS_PERIODS = 5;
/** An increase of at least this much is marked as progress (AC3). */
export const PROGRESS_THRESHOLD = 0.5;

export type MyProgressPeriod = { id: string; title: string };

export type MyProgressCell = {
  periodId: string;
  /** "no_evaluation" also when the competency is not in that period. */
  status: MyRelationStatus;
  /** Null unless the cell is scored. Not rounded. */
  score: number | null;
};

export type MyProgressRow = {
  competencyId: string;
  competencyName: string;
  /** One cell per period, in the order of `periods`. */
  cells: MyProgressCell[];
  /** Newest − oldest period, of the shown one decimal scores; null with a reason when any chosen period is not scored (AC4). */
  difference: number | null;
  reason: string | null;
  /** True when the difference is at least PROGRESS_THRESHOLD (AC3). */
  progress: boolean;
};

export type MyCompetencyProgress = {
  relation: Relation;
  /** Oldest first. */
  periods: MyProgressPeriod[];
  /** Competencies of all periods, sorted by name. */
  rows: MyProgressRow[];
};

/**
 * Puts one relation's competency scores of the given periods side by side (AC2)
 * and works out newest − oldest (AC3). `views` must be oldest first. Mentor and
 * program team use their combined cell score only, not per rater.
 */
export function buildMyCompetencyProgress(
  views: readonly MyPeriodResultView[],
  relation: Relation,
): MyCompetencyProgress {
  const periods = views.map((view) => ({ id: view.period.id, title: view.period.title }));
  const cellMaps = views.map(
    (view) =>
      new Map(
        view.competencies.map((competency) => [
          competency.id,
          { name: competency.name, cell: competency.relations.find((c) => c.relation === relation) },
        ]),
      ),
  );

  const ids = new Set(cellMaps.flatMap((map) => [...map.keys()]));
  const rows: MyProgressRow[] = [...ids].map((id) => {
    const found = cellMaps.map((map) => map.get(id));
    const cells = found.map((item, index) => toCell(periods[index].id, item?.cell));
    const { difference, reason } = differenceOf(relation, found, cells);
    return {
      competencyId: id,
      // The newest name, if the competency was renamed between periods.
      competencyName: found.findLast((item) => item !== undefined)?.name ?? "",
      cells,
      difference,
      reason,
      progress: difference !== null && difference >= PROGRESS_THRESHOLD,
    };
  });

  rows.sort(
    (a, b) =>
      a.competencyName.localeCompare(b.competencyName, "tr") ||
      a.competencyId.localeCompare(b.competencyId),
  );

  return { relation, periods, rows };
}

/**
 * AC4: a difference only when every chosen period is scored, not just the
 * oldest and newest; then newest − oldest with the US 3.3.4 rounding.
 * Otherwise a reason: a hidden (insufficient responses) cell anywhere wins.
 */
function differenceOf(
  relation: Relation,
  found: readonly ({ cell: MyRelationCell | undefined } | undefined)[],
  cells: readonly MyProgressCell[],
): { difference: number | null; reason: string | null } {
  if (cells.every((cell) => cell.status === "scored")) {
    const { difference, reason } = compareCells(relation, found[0]?.cell, found.at(-1)?.cell);
    return { difference, reason };
  }
  const insufficient = cells.some((cell) => cell.status === "insufficient_responses");
  return {
    difference: null,
    reason: insufficient ? COMPARISON_REASONS.insufficientResponses : COMPARISON_REASONS.noData,
  };
}

function toCell(periodId: string, cell: MyRelationCell | undefined): MyProgressCell {
  if (!cell) return { periodId, status: "no_evaluation", score: null };
  const scored =
    cell.status === "scored" && typeof cell.score === "number" && Number.isFinite(cell.score);
  return {
    periodId,
    status: scored ? "scored" : cell.status === "scored" ? "no_evaluation" : cell.status,
    // A hidden (insufficient responses) score is never passed on.
    score: scored ? cell.score : null,
  };
}
