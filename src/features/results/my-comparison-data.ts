// US 3.3.4 – server-only data for "/sonuclarim/karsilastir". Reuses Ahmet's
// US 3.2.2 loaders (my-results-data.ts), so role checks, publication checks and
// threshold masking are exactly the same as on the single period pages.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { compareMyPeriods, type MyPeriodComparison } from "./compare-my-periods";
import type { MyResultPeriodListItem } from "./load-my-results";
import { getMyScoreSummaryData } from "./my-period-scores-data";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";

export type MyComparisonPageData = {
  /** The participant's published periods, for the two selects. */
  periods: MyResultPeriodListItem[];
  /** Selected ids, only when they are in `periods`; used as the selects' values. */
  firstId: string | null;
  secondId: string | null;
  /** Null until two different published periods are chosen. */
  comparison: MyPeriodComparison | null;
  /** True when fewer than two published periods exist (AC4). */
  notEnoughPeriods: boolean;
  /** True when both ids were sent but they are the same period. */
  samePeriodChosen: boolean;
};

const periodIdSchema = z.guid();

/** Reads the two periods from the query and compares them for the signed-in participant. */
export async function getMyComparisonData(
  firstId: unknown,
  secondId: unknown,
): Promise<ActionResult<MyComparisonPageData>> {
  const periodsResult = await getMyResultPeriodsData();
  if (!periodsResult.ok) return periodsResult;
  const periods = periodsResult.data;

  const empty: MyComparisonPageData = {
    periods,
    firstId: null,
    secondId: null,
    comparison: null,
    notEnoughPeriods: false,
    samePeriodChosen: false,
  };

  if (periods.length < 2) return { ok: true, data: { ...empty, notEnoughPeriods: true } };

  const knownIds = new Set(periods.map((period) => period.id));
  const first = toKnownId(firstId, knownIds);
  const second = toKnownId(secondId, knownIds);
  const selected = { ...empty, firstId: first, secondId: second };

  // An unknown, broken or repeated id shows the selection form, not an error.
  if (first === null || second === null) return { ok: true, data: selected };
  if (first === second) return { ok: true, data: { ...selected, samePeriodChosen: true } };

  const [firstResult, secondResult, firstScores, secondScores] = await Promise.all([
    getMyPeriodResultsData(first),
    getMyPeriodResultsData(second),
    // US 3.3.1 overall and US 3.3.2 type scores (get_my_scores), already masked there.
    getMyScoreSummaryData(first),
    getMyScoreSummaryData(second),
  ]);
  if (!firstResult.ok) return firstResult;
  if (!secondResult.ok) return secondResult;

  return {
    ok: true,
    data: {
      ...selected,
      comparison: compareMyPeriods(
        firstResult.data,
        secondResult.data,
        // If the scores fail, the competency comparison still shows; the
        // overall and type rows are left out (the error is already in the server log).
        firstScores.ok && secondScores.ok
          ? { first: firstScores.data.overall, second: secondScores.data.overall }
          : null,
        {
          typeScores:
            firstScores.ok && secondScores.ok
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
