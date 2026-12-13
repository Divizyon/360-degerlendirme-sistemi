// US 3.3.4 (T3.3.4-1) – compares two of the participant's published periods.
// Pure: no React or database imports. The two periods come already loaded and
// already masked by load-my-results.ts (threshold, anonymity), so nothing here
// can show more than the single period pages do. The overall period score comes
// from my-period-scores.ts (US 3.3.1), already hidden when peer is hidden.

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import type { MyPeriodResultView, MyRelationCell } from "./load-my-results";
import type { MyOverallScore } from "./my-period-scores";

export const COMPARISON_REASONS = {
  noData: "Bu dönemlerden birinde veri yok.",
  insufficientResponses: "Yeterli yanıt yok.",
} as const;

export type MyComparisonCell = {
  relation: Relation;
  /** Score in the first period; null unless that cell is scored. Not rounded. */
  first: number | null;
  /** Score in the second period; null unless that cell is scored. Not rounded. */
  second: number | null;
  /**
   * round1(second) − round1(first), itself rounded to one decimal: the
   * difference of the scores as shown (formatScore), so the table adds up.
   * Null when one side has no score (AC3).
   */
  difference: number | null;
  /** Why there is no difference; null when there is one. */
  reason: string | null;
};

export type MyComparisonRow = {
  competencyId: string;
  competencyName: string;
  /** One cell per relation, in RELATIONS order. */
  cells: MyComparisonCell[];
};

/** The overall period score of both periods; same rules as a competency cell. */
export type MyOverallComparison = Omit<MyComparisonCell, "relation">;

export type MyPeriodComparison = {
  first: { id: string; title: string };
  second: { id: string; title: string };
  /** Overall period score row; null when the scores could not be loaded. */
  overall: MyOverallComparison | null;
  /** Competencies of both periods, sorted by name. */
  rows: MyComparisonRow[];
};

/**
 * Puts the competency × relation scores of two periods side by side (AC1) and
 * works out the difference second − first of the shown, one decimal scores (AC2). A difference is given only
 * when both cells are scored; otherwise a reason is given (AC3). Mentor and
 * program team are compared by their combined cell score only, not per rater.
 */
export function compareMyPeriods(
  first: MyPeriodResultView,
  second: MyPeriodResultView,
  overall?: { first: MyOverallScore; second: MyOverallScore } | null,
): MyPeriodComparison {
  const firstById = new Map(first.competencies.map((item) => [item.id, item]));
  const secondById = new Map(second.competencies.map((item) => [item.id, item]));

  const ids = new Set([...firstById.keys(), ...secondById.keys()]);
  const rows: MyComparisonRow[] = [...ids].map((id) => {
    const firstCompetency = firstById.get(id);
    const secondCompetency = secondById.get(id);
    return {
      competencyId: id,
      // The newer name, if the competency was renamed between periods.
      competencyName: secondCompetency?.name ?? firstCompetency?.name ?? "",
      cells: RELATIONS.map((relation) =>
        compareCells(
          relation,
          firstCompetency?.relations.find((cell) => cell.relation === relation),
          secondCompetency?.relations.find((cell) => cell.relation === relation),
        ),
      ),
    };
  });

  rows.sort(
    (a, b) =>
      a.competencyName.localeCompare(b.competencyName, "tr") ||
      a.competencyId.localeCompare(b.competencyId),
  );

  return {
    first: { id: first.period.id, title: first.period.title },
    second: { id: second.period.id, title: second.period.title },
    overall: overall ? compareOverall(overall.first, overall.second) : null,
    rows,
  };
}

/** Overall score row: a difference only when both are scored; a hidden side shows no score. */
function compareOverall(first: MyOverallScore, second: MyOverallScore): MyOverallComparison {
  const firstScore = first.status === "scored" ? first.score : null;
  const secondScore = second.status === "scored" ? second.score : null;
  if (firstScore !== null && secondScore !== null) {
    return {
      first: firstScore,
      second: secondScore,
      difference: roundedDifference(firstScore, secondScore),
      reason: null,
    };
  }
  const hidden = first.status === "hidden" || second.status === "hidden";
  return {
    first: firstScore,
    second: secondScore,
    difference: null,
    reason: hidden ? COMPARISON_REASONS.insufficientResponses : COMPARISON_REASONS.noData,
  };
}

/**
 * One relation's two cells (older, newer): the difference of the shown scores,
 * or the reason there is none. Also used by US 3.3.5 (my-competency-progress.ts).
 */
export function compareCells(
  relation: Relation,
  firstCell: MyRelationCell | undefined,
  secondCell: MyRelationCell | undefined,
): MyComparisonCell {
  const first = scoreOf(firstCell);
  const second = scoreOf(secondCell);

  if (first !== null && second !== null) {
    const difference = roundedDifference(first, second);
    return { relation, first, second, difference, reason: null };
  }

  // A hidden peer score must not be worked out from a difference, so a side
  // without enough responses shows no score and no difference.
  const insufficient =
    firstCell?.status === "insufficient_responses" ||
    secondCell?.status === "insufficient_responses";

  return {
    relation,
    first,
    second,
    difference: null,
    reason: insufficient ? COMPARISON_REASONS.insufficientResponses : COMPARISON_REASONS.noData,
  };
}

/**
 * One decimal, the same rule as formatScore. Also used on the difference, so a
 * floating point remainder (e.g. 0.30000000000000004) does not stay.
 */
/** round1(second) − round1(first), rounded again so no floating point remainder stays. */
function roundedDifference(first: number, second: number): number {
  return roundToOneDecimal(roundToOneDecimal(second) - roundToOneDecimal(first));
}

function roundToOneDecimal(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/** The cell's score, only when it is scored and a finite number. */
function scoreOf(cell: MyRelationCell | undefined): number | null {
  if (!cell || cell.status !== "scored") return null;
  return typeof cell.score === "number" && Number.isFinite(cell.score) ? cell.score : null;
}

/**
 * A difference with one decimal, Turkish comma and a sign: "+0,4", "−0,3"
 * (U+2212 minus sign), "0,0". Rounds like formatScore.
 */
export function formatDifference(difference: number): string {
  const magnitude = formatScore(Math.abs(difference));
  if (magnitude === "0,0") return "0,0";
  return `${difference > 0 ? "+" : "−"}${magnitude}`;
}
