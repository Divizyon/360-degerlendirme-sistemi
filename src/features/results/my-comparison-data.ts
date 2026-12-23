// US 3.3.4 – server-only data for "/sonuclarim/karsilastir". Role, ownership and publication checks and
// identity stripping are in the loaders behind my-journey-data.ts, the same as on "/sonuclarim".
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { RELATIONS, type Relation } from "./calculate-results";
import { compareMyPeriods, type MyPeriodComparison } from "./compare-my-periods";
import { choosePeriodPair } from "./comparison-overview";
import type { MyResultPeriodListItem } from "./load-my-results";
import type { JourneyPeriod } from "./my-journey";
import { getMyPeriodsByEnd, loadMyPeriods, loadPeriodIterations, type PeriodIteration } from "./my-journey-data";

export type MyComparisonPageData = {
  /** The participant's published periods, newest first by end date, for the pickers. */
  periods: MyResultPeriodListItem[];
  /** Iteration of each period, for the "Dönem" choice; empty when not known. */
  iterations: ReadonlyMap<string, PeriodIteration>;
  /** Selected ids, always from `periods`. With no choice: the two newest, older first. */
  firstId: string | null;
  secondId: string | null;
  /** All loaded periods, oldest first. */
  journey: JourneyPeriod[];
  /** Null when the same period is chosen twice or fewer than two exist. */
  comparison: { first: JourneyPeriod; second: JourneyPeriod; details: MyPeriodComparison } | null;
  /** Relation the details table is filtered to; null = all relations. Display only. */
  relation: Relation | null;
};

const periodIdSchema = z.guid();
const relationSchema = z.enum(RELATIONS);

/** Reads the two periods from the query and compares them for the signed-in participant. */
export async function getMyComparisonData(
  firstParam: unknown,
  secondParam: unknown,
  relation?: unknown,
): Promise<ActionResult<MyComparisonPageData>> {
  const periodsResult = await getMyPeriodsByEnd();
  if (!periodsResult.ok) return periodsResult;
  const periods = periodsResult.data;

  const parsedRelation = relationSchema.safeParse(Array.isArray(relation) ? relation[0] : relation);
  const base: MyComparisonPageData = {
    periods,
    iterations: new Map(),
    firstId: null,
    secondId: null,
    journey: [],
    comparison: null,
    // An unknown value shows all relations, not an error.
    relation: parsedRelation.success ? parsedRelation.data : null,
  };
  if (periods.length === 0) return { ok: true, data: base };

  const knownIds = new Set(periods.map((period) => period.id));
  const pair =
    periods.length < 2 ? null : choosePeriodPair(periods, toKnownId(firstParam, knownIds), toKnownId(secondParam, knownIds));
  const [loaded, iterations] = await Promise.all([
    loadMyPeriods(periods, [pair?.firstId, pair?.secondId]),
    pair ? loadPeriodIterations(periods.map((period) => period.id)) : new Map<string, PeriodIteration>(),
  ]);
  if (!loaded.ok) return loaded;
  const data = { ...base, iterations, journey: loaded.data.map((period) => period.journey) };
  if (!pair) return { ok: true, data };

  const selected = { ...data, firstId: pair.firstId, secondId: pair.secondId };
  const first = loaded.data.find((period) => period.view.period.id === pair.firstId);
  const second = loaded.data.find((period) => period.view.period.id === pair.secondId);
  // The same period twice shows the selection, not an error.
  if (pair.samePeriod || !first || !second) return { ok: true, data: selected };
  return {
    ok: true,
    data: {
      ...selected,
      comparison: {
        first: first.journey,
        second: second.journey,
        details: compareMyPeriods(first.view, second.view),
      },
    },
  };
}

/** The first value of a query parameter, if it is a valid id from the list. */
function toKnownId(value: unknown, knownIds: ReadonlySet<string>): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = periodIdSchema.safeParse(raw);
  return parsed.success && knownIds.has(parsed.data) ? parsed.data : null;
}
