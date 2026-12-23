// BUGRA-UI-01 (CU-z8r3fedka0) – pure helpers for the period comparison page:
// the default periods, their order, the summary card count and the overall
// score line across published periods. No React or database imports. Nothing
// here makes a new score: every number comes from the loaders as it is.

import type { MyPeriodComparison } from "./compare-my-periods";
import type { MyResultPeriodListItem } from "./load-my-results";
import type { MyOverallScore } from "./my-period-scores";

/** At most this many periods on the overall score line (newest ones). */
export const MAX_TREND_PERIODS = 8;

/**
 * The two ids with the older period first, so "Önceki" and "Sonraki" stay
 * true and the difference is always newer − older (AC3). Order is the list
 * order (newest first); an id not in the list keeps its place.
 */
export function orderOlderFirst(
  periods: readonly Pick<MyResultPeriodListItem, "id">[],
  a: string,
  b: string,
): { firstId: string; secondId: string } {
  const indexOf = (id: string) => periods.findIndex((period) => period.id === id);
  const indexA = indexOf(a);
  const indexB = indexOf(b);
  if (indexA === -1 || indexB === -1) return { firstId: a, secondId: b };
  return indexA > indexB ? { firstId: a, secondId: b } : { firstId: b, secondId: a };
}

/**
 * Options of one period picker (Efe rev29). Every period can be chosen except
 * the one already chosen on the other side; the side the pick usually comes
 * from is offered first without forcing it ("Karşılaştırılan dönem" = older
 * than the other choice, "Dönem" = newer). Within each group the list stays
 * newest first.
 */
export function orderPickerPeriods<T extends Pick<MyResultPeriodListItem, "id">>(
  periods: readonly T[],
  otherId: string | null,
  side: "first" | "second",
): { period: T; taken: boolean }[] {
  const otherIndex = periods.findIndex((period) => period.id === otherId);
  const isPreferred = (index: number) =>
    otherIndex === -1 || (side === "first" ? index > otherIndex : index < otherIndex);
  const rest = periods.map((period, index) => ({ period, index })).filter(({ index }) => index !== otherIndex);
  return [
    ...rest.filter(({ index }) => isPreferred(index)),
    ...rest.filter(({ index }) => !isPreferred(index)),
    ...(otherIndex === -1 ? [] : [{ period: periods[otherIndex]!, index: otherIndex }]),
  ].map(({ period, index }) => ({ period, taken: index === otherIndex }));
}

/**
 * The two periods to compare, from the ids in the query (already checked to
 * be in the list, or null). `periods` is newest first and has at least two
 * items. A pair chosen by the user keeps its sides (the swap button); a side the
 * page fills in itself makes the pair older first.
 * - none given: the two newest periods;
 * - only "Önceki" given: the next newer period as "Sonraki";
 * - only "Sonraki" given: the next older period as "Önceki";
 * - a given period with no neighbour on that side: its other neighbour, in order;
 * - both given: as they are; the same id twice is `samePeriod`.
 */
export function choosePeriodPair(
  periods: readonly Pick<MyResultPeriodListItem, "id">[],
  first: string | null,
  second: string | null,
): { firstId: string; secondId: string; samePeriod: boolean } {
  if (first !== null && second !== null) {
    return { firstId: first, secondId: second, samePeriod: first === second };
  }
  const given = first ?? second;
  const index = given === null ? -1 : periods.findIndex((period) => period.id === given);
  if (given === null || index === -1) {
    // The page opens with the two newest published periods (task flow step 1).
    return { firstId: periods[1].id, secondId: periods[0].id, samePeriod: false };
  }
  const newer = periods[index - 1]?.id;
  const older = periods[index + 1]?.id;
  // The neighbour on the side the user left open; if there is none, the other side.
  const other = (first !== null ? (newer ?? older) : (older ?? newer)) as string;
  return { ...orderOlderFirst(periods, given, other), samePeriod: false };
}

/**
 * Competencies with a difference in at least one relation: scored on both
 * sides of the same relation ("Ortak yetkinlik" card).
 */
export function countCommonCompetencies(comparison: Pick<MyPeriodComparison, "rows">): number {
  return comparison.rows.filter((row) => row.cells.some((cell) => cell.difference !== null)).length;
}

export type OverallTrendPoint = {
  periodId: string;
  title: string;
  /** Null when the score is hidden, not computed or could not be loaded; never 0. */
  score: number | null;
  status: MyOverallScore["status"] | "not_loaded";
};

/**
 * The overall score of the newest MAX_TREND_PERIODS periods, oldest first.
 * `periods` is newest first. A period whose score is missing gets a point
 * without a score, so the line shows a gap there and not a drop to 0.
 */
export function buildOverallTrend(
  periods: readonly Pick<MyResultPeriodListItem, "id" | "title">[],
  overallById: ReadonlyMap<string, MyOverallScore>,
): OverallTrendPoint[] {
  return periods
    .slice(0, MAX_TREND_PERIODS)
    .reverse()
    .map((period) => {
      const overall = overallById.get(period.id);
      if (!overall) {
        return { periodId: period.id, title: period.title, score: null, status: "not_loaded" };
      }
      return {
        periodId: period.id,
        title: period.title,
        score: overall.status === "scored" && Number.isFinite(overall.score) ? overall.score : null,
        status: overall.status,
      };
    });
}

/** Ids whose overall score the trend line needs (newest MAX_TREND_PERIODS). */
export function trendPeriodIds(periods: readonly Pick<MyResultPeriodListItem, "id">[]): string[] {
  return periods.slice(0, MAX_TREND_PERIODS).map((period) => period.id);
}

export type IterationOption = { id: string; name: string; periodId: string | null; selected: boolean };

/**
 * "Dönem" choice of one side: each program period (iteration) with the sprint it opens, the newest one
 * not taken by the other side (null when there is none). Empty when the periods are all in one
 * iteration or an iteration is not known, because the choice would then hide a sprint.
 */
export function iterationOptions(
  periods: readonly Pick<MyResultPeriodListItem, "id">[],
  iterations: ReadonlyMap<string, { id: string; name: string }>,
  selectedId: string | null,
  otherId: string | null,
): IterationOption[] {
  if (periods.some((period) => !iterations.has(period.id))) return [];
  const byId = new Map<string, IterationOption>();
  for (const { id } of periods) {
    const iteration = iterations.get(id)!;
    const option = byId.get(iteration.id) ?? { ...iteration, periodId: null, selected: false };
    if (option.periodId === null && id !== otherId) option.periodId = id;
    if (id === selectedId) option.selected = true;
    byId.set(iteration.id, option);
  }
  return byId.size > 1 ? [...byId.values()] : [];
}
