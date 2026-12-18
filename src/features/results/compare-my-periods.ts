// US 3.3.4 (T3.3.4-1) – compares two of the participant's published periods.
// US 7.1.1 (T7.1.1-02) – adds the evaluation type scores and the change
// direction (increase, decrease, unchanged), and a mentor mode for the mentor
// screen (T7.3.1-01, T7.3.1-03).
// Pure: no React or database imports. The two periods come already loaded and
// already masked by load-my-results.ts (threshold, anonymity), so nothing here
// can show more than the single period pages do. The overall period score comes
// from my-period-scores.ts (US 3.3.1), already hidden when peer is hidden.
//
// Mentor mode contract (T7.3.1): the mentor screen loads its data another way,
// so its inputs must still carry `raterCount` on every peer cell and a hidden
// peer type score as `hidden`. As a second layer, mentor mode itself treats a
// peer cell with fewer than MIN_ANONYMOUS_RATER_COUNT raters (or an unknown
// count) as "Yeterli yanıt yok", and hides the overall score when the type
// scores could not be loaded (fail-closed).

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import type { MyPeriodResultView, MyRelationCell, MyRelationStatus } from "./load-my-results";
import { MIN_ANONYMOUS_RATER_COUNT } from "./result-rows";
import {
  MY_TYPE_SCORE_ORDER,
  type MyOverallScore,
  type MyScoreType,
  type MyTypeScore,
} from "./my-period-scores";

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

/**
 * One score of both periods (overall or one evaluation type); same rules as a
 * competency cell. The side statuses tell a hidden score from a missing one
 * (chart: "Yeterli yanıt yok" vs no bar).
 */
export type MyOverallComparison = Omit<MyComparisonCell, "relation"> & {
  firstStatus: MyRelationStatus;
  secondStatus: MyRelationStatus;
};

/** One evaluation type's score in both periods (US 7.1.1 AC2). */
export type MyTypeComparison = MyOverallComparison & { type: MyScoreType };

/**
 * Who looks at the comparison (Kararlar 7). Participant: with fewer than 3
 * peers only the peer type score is hidden. Mentor: the peer and the overall
 * score are hidden ("Yeterli yanıt yok") and no difference is worked out.
 */
export type ComparisonMode = "participant" | "mentor";

export type MyPeriodComparison = {
  first: { id: string; title: string };
  second: { id: string; title: string };
  /** Overall period score row; null when the scores could not be loaded. */
  overall: MyOverallComparison | null;
  /** Evaluation type scores in MY_TYPE_SCORE_ORDER; empty when they could not be loaded. */
  types: MyTypeComparison[];
  /** Competencies of both periods, sorted by name. */
  rows: MyComparisonRow[];
};

/** Increase, decrease or no change of a difference (Kararlar 5: the threshold is 0). */
export type ChangeDirection = "increase" | "decrease" | "unchanged";

export const CHANGE_LABELS: Record<ChangeDirection, string> = {
  increase: "Artış",
  decrease: "Azalış",
  unchanged: "Değişmedi",
};

/**
 * Kararlar 5: a difference of 0 is "değişmedi", above 0 an increase, below 0 a
 * decrease. The same rule on the participant and the mentor screen.
 */
export function changeDirection(difference: number): ChangeDirection {
  if (difference > 0) return "increase";
  if (difference < 0) return "decrease";
  return "unchanged";
}

/**
 * Puts the competency × relation scores of two periods side by side (AC1) and
 * works out the difference second − first of the shown, one decimal scores (AC2). A difference is given only
 * when both cells are scored; otherwise a reason is given (AC3). Mentor and
 * program team are compared by their combined cell score only, not per rater.
 *
 * Mentor mode (Kararlar 7): inputs must carry `raterCount` on peer cells and a
 * hidden peer type score as `hidden`. A peer cell with an unknown or too small
 * rater count is hidden here too (maskPeerCellForMentor), and the overall score
 * is hidden in a period whose peer score is hidden or whose type scores could
 * not be loaded.
 */
export function compareMyPeriods(
  first: MyPeriodResultView,
  second: MyPeriodResultView,
  overall?: { first: MyOverallScore; second: MyOverallScore } | null,
  options: {
    /** Evaluation type scores of both periods (US 7.1.1 AC2); null when not loaded. */
    typeScores?: { first: MyTypeScore[]; second: MyTypeScore[] } | null;
    mode?: ComparisonMode;
  } = {},
): MyPeriodComparison {
  const mode = options.mode ?? "participant";
  const firstById = new Map(first.competencies.map((item) => [item.id, item]));
  const secondById = new Map(second.competencies.map((item) => [item.id, item]));
  const cellOf = (
    competency: MyPeriodResultView["competencies"][number] | undefined,
    relation: Relation,
  ) => {
    const cell = competency?.relations.find((item) => item.relation === relation);
    return mode === "mentor" ? maskPeerCellForMentor(cell) : cell;
  };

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
          cellOf(firstCompetency, relation),
          cellOf(secondCompetency, relation),
        ),
      ),
    };
  });

  rows.sort(
    (a, b) =>
      a.competencyName.localeCompare(b.competencyName, "tr") ||
      a.competencyId.localeCompare(b.competencyId),
  );

  const typeScores = options.typeScores ?? null;
  // Mentor mode: in a period where the peer score is hidden, the overall score
  // is hidden too (Kararlar 7). Checked here as well, not only in the database.
  // Fail-closed: without type scores the peer state is unknown, so it is hidden.
  // A period with no peer type row at all (no peer evaluation) keeps its score.
  const peerHidden = (scores: readonly MyTypeScore[]) =>
    scores.some((score) => score.type === "teammate" && score.status === "hidden");
  const hideOverall = (score: MyOverallScore, scores: readonly MyTypeScore[] | undefined) =>
    mode === "mentor" && (scores === undefined || peerHidden(scores))
      ? ({ status: "hidden" } as const)
      : score;

  return {
    first: { id: first.period.id, title: first.period.title },
    second: { id: second.period.id, title: second.period.title },
    overall: overall
      ? compareScores(
          sideOf(hideOverall(overall.first, typeScores?.first)),
          sideOf(hideOverall(overall.second, typeScores?.second)),
        )
      : null,
    types: typeScores ? compareTypes(typeScores.first, typeScores.second) : [],
    rows,
  };
}

/**
 * Mentor mode, second layer (Kararlar 7): a peer cell with an unknown rater
 * count or fewer than MIN_ANONYMOUS_RATER_COUNT raters is treated as
 * "insufficient_responses" with no score. A cell without any evaluation
 * ("no_evaluation") and every other relation are left as they are.
 */
export function maskPeerCellForMentor(
  cell: MyRelationCell | undefined,
): MyRelationCell | undefined {
  if (!cell || cell.relation !== "teammate" || cell.status === "no_evaluation") return cell;
  const enoughRaters =
    typeof cell.raterCount === "number" && cell.raterCount >= MIN_ANONYMOUS_RATER_COUNT;
  if (enoughRaters && cell.status === "scored") return cell;
  return { ...cell, status: "insufficient_responses", score: null, raters: [] };
}

type ScoreSide = { status: MyRelationStatus; score: number | null };

/** One side of an overall or type score, as a status and a number. */
function sideOf(score: MyOverallScore | MyTypeScore | undefined): ScoreSide {
  if (!score) return { status: "no_evaluation", score: null };
  if (score.status === "hidden") return { status: "insufficient_responses", score: null };
  if (score.status === "scored" && Number.isFinite(score.score)) {
    return { status: "scored", score: score.score };
  }
  return { status: "no_evaluation", score: null };
}

/** The types scored or hidden in either period, in MY_TYPE_SCORE_ORDER. */
function compareTypes(
  first: readonly MyTypeScore[],
  second: readonly MyTypeScore[],
): MyTypeComparison[] {
  return MY_TYPE_SCORE_ORDER.flatMap((type) => {
    const firstScore = first.find((score) => score.type === type);
    const secondScore = second.find((score) => score.type === type);
    if (!firstScore && !secondScore) return [];
    return [{ type, ...compareScores(sideOf(firstScore), sideOf(secondScore)) }];
  });
}

/** Overall or type row: a difference only when both are scored; a hidden side shows no score (AC4, AC5). */
function compareScores(first: ScoreSide, second: ScoreSide): MyOverallComparison {
  const statuses = { firstStatus: first.status, secondStatus: second.status };
  if (first.score !== null && second.score !== null) {
    return {
      first: first.score,
      second: second.score,
      difference: roundedDifference(first.score, second.score),
      reason: null,
      ...statuses,
    };
  }
  const hidden =
    first.status === "insufficient_responses" || second.status === "insufficient_responses";
  return {
    first: first.score,
    second: second.score,
    difference: null,
    reason: hidden ? COMPARISON_REASONS.insufficientResponses : COMPARISON_REASONS.noData,
    ...statuses,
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

/**
 * The change in words, for the table and the chart (US 7.1.1 AC3, Kararlar 5):
 * "+0,4 Artış", "−0,3 Azalış", "0,0 Değişmedi"; with no difference, the reason
 * (or "—").
 */
export function describeChange(cell: Pick<MyComparisonCell, "difference" | "reason">): string {
  if (cell.difference === null) return cell.reason ?? "—";
  return `${formatDifference(cell.difference)} ${CHANGE_LABELS[changeDirection(cell.difference)]}`;
}
