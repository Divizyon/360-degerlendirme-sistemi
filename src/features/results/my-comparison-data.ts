// US 3.3.4 – server-only data for "/sonuclarim/karsilastir". Reuses Ahmet's
// US 3.2.2 loaders (my-results-data.ts), so role checks, publication checks and
// threshold masking are exactly the same as on the single period pages.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { RELATIONS, type Relation } from "./calculate-results";
import { compareMyPeriods, type MyPeriodComparison } from "./compare-my-periods";
import {
  buildOverallTrend,
  choosePeriodPair,
  type OverallTrendPoint,
  trendPeriodIds,
} from "./comparison-overview";
import type { MyResultPeriodListItem } from "./load-my-results";
import type { MyOverallScore } from "./my-period-scores";
import { getMyScoreSummaryData } from "./my-period-scores-data";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";

export type MyComparisonPageData = {
  /** The participant's published periods, newest first, for the two pickers. */
  periods: MyResultPeriodListItem[];
  /**
   * Selected ids, always from `periods`, older first. With no choice in the
   * query these are the two newest periods.
   */
  firstId: string | null;
  secondId: string | null;
  /** Null when the same period is chosen twice or fewer than two exist. */
  comparison: MyPeriodComparison | null;
  /** Overall score of the newest published periods, oldest first. Empty without a comparison. */
  trend: OverallTrendPoint[];
  /** True when fewer than two published periods exist (AC4). */
  notEnoughPeriods: boolean;
  /** True when both ids were sent but they are the same period. */
  samePeriodChosen: boolean;
  /** Relation the competency table is filtered to; null = all relations. Display only. */
  relation: Relation | null;
};

const periodIdSchema = z.guid();
const relationSchema = z.enum(RELATIONS);

/** Reads the two periods from the query and compares them for the signed-in participant. */
export async function getMyComparisonData(
  firstId: unknown,
  secondId: unknown,
  relation?: unknown,
): Promise<ActionResult<MyComparisonPageData>> {
  const periodsResult = await getMyResultPeriodsData();
  if (!periodsResult.ok) return periodsResult;
  const periods = periodsResult.data;

  const relationValue = Array.isArray(relation) ? relation[0] : relation;
  const parsedRelation = relationSchema.safeParse(relationValue);

  const empty: MyComparisonPageData = {
    periods,
    firstId: null,
    secondId: null,
    comparison: null,
    trend: [],
    notEnoughPeriods: false,
    samePeriodChosen: false,
    // An unknown value shows all relations, not an error.
    relation: parsedRelation.success ? parsedRelation.data : null,
  };

  if (periods.length < 2) return { ok: true, data: { ...empty, notEnoughPeriods: true } };

  const knownIds = new Set(periods.map((period) => period.id));
  // Older first, so "Önceki" and "Sonraki" stay true and the difference is newer − older.
  const {
    firstId: first,
    secondId: second,
    samePeriod,
  } = choosePeriodPair(periods, toKnownId(firstId, knownIds), toKnownId(secondId, knownIds));

  // The same period twice shows the selection, not an error.
  if (samePeriod) {
    return {
      ok: true,
      data: { ...empty, firstId: first, secondId: second, samePeriodChosen: true },
    };
  }
  const selected = { ...empty, firstId: first, secondId: second };

  // US 3.3.1 overall and US 3.3.2 type scores (get_my_scores), already masked
  // there; loaded for the two periods and for the overall score line.
  const scoreIds = [...new Set([first, second, ...trendPeriodIds(periods)])];
  const [firstResult, secondResult, scoreResults] = await Promise.all([
    getMyPeriodResultsData(first),
    getMyPeriodResultsData(second),
    Promise.all(scoreIds.map((id) => getMyScoreSummaryData(id))),
  ]);
  if (!firstResult.ok) return firstResult;
  if (!secondResult.ok) return secondResult;

  const scoresById = new Map(scoreIds.map((id, index) => [id, scoreResults[index]]));
  const firstScores = scoresById.get(first);
  const secondScores = scoresById.get(second);
  const overallById = new Map<string, MyOverallScore>();
  for (const [id, scores] of scoresById) {
    // A period whose scores failed stays out; the line shows no point there.
    if (scores.ok) overallById.set(id, scores.data.overall);
  }

  return {
    ok: true,
    data: {
      ...selected,
      trend: buildOverallTrend(periods, overallById),
      comparison: compareMyPeriods(
        firstResult.data,
        secondResult.data,
        // If the scores fail, the competency comparison still shows; the
        // overall and type rows are left out (the error is already in the server log).
        firstScores?.ok && secondScores?.ok
          ? { first: firstScores.data.overall, second: secondScores.data.overall }
          : null,
        {
          typeScores:
            firstScores?.ok && secondScores?.ok
              ? { first: firstScores.data.typeScores, second: secondScores.data.typeScores }
              : null,
          mode: "participant",
        },
      ),
    },
  };
}

/** The first value of a query parameter, if it is a valid id from the list. */
function toKnownId(value: unknown, knownIds: ReadonlySet<string>): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = periodIdSchema.safeParse(raw);
  return parsed.success && knownIds.has(parsed.data) ? parsed.data : null;
}
