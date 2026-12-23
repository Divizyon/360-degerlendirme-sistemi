// Server-only data for the tabs of "/sonuclarim" and for "/sonuclarim/karsilastir". Session, role,
// ownership and publication checks are in the loaders used here (my-results-data.ts, my-period-scores-data.ts).
import "server-only";

import type { ActionResult } from "@/lib/action-result";

import type { MyPeriodResultView, MyResultPeriodListItem } from "./load-my-results";
import { RESULT_MESSAGES } from "./messages";
import { orderByPeriodEnd } from "./my-baseline-inventory";
import { buildJourneyPeriod, type JourneyPeriod, MAX_JOURNEY_PERIODS, type PeriodScoreSummary } from "./my-journey";
import { getMyScoreSummaryData } from "./my-period-scores-data";
import { loadPeriodEndDates } from "./my-progress-data";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";
import { check, lazyClient, logTo } from "./supabase-deps";

/** Published periods, newest first by when the period ended: a sprint published late keeps its place. */
export async function getMyPeriodsByEnd(): Promise<ActionResult<MyResultPeriodListItem[]>> {
  const periods = await getMyResultPeriodsData();
  if (!periods.ok) return periods;
  try {
    return { ok: true, data: orderByPeriodEnd(periods.data, await loadPeriodEndDates(periods.data.map(({ id }) => id))) };
  } catch (error) {
    logTo("getMyPeriodsByEnd")(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}

export type LoadedPeriod = {
  journey: JourneyPeriod;
  view: MyPeriodResultView;
  /** Null when the scores could not be read (logged); the competency scores still show. */
  scores: PeriodScoreSummary | null;
};

/**
 * The newest MAX_JOURNEY_PERIODS periods and the ones in `alsoIds`, oldest first. `periods` is the
 * checked list of getMyPeriodsByEnd. A period whose results cannot be read fails the whole: a chart
 * without it would be wrong.
 */
export async function loadMyPeriods(
  periods: readonly MyResultPeriodListItem[],
  alsoIds: readonly (string | null | undefined)[] = [],
): Promise<ActionResult<LoadedPeriod[]>> {
  const wanted = periods.filter((period, index) => index < MAX_JOURNEY_PERIODS || alsoIds.includes(period.id)).toReversed();
  const loaded = await Promise.all(
    wanted.map(async ({ id, title }) => {
      const [view, scores] = await Promise.all([getMyPeriodResultsData(id), getMyScoreSummaryData(id)]);
      return { title, view, scores };
    }),
  );
  const data: LoadedPeriod[] = [];
  for (const { title, view, scores } of loaded) {
    if (!view.ok) return view;
    const summary = scores.ok ? scores.data : null;
    // The list title carries the round of a repeated evaluation; the single view does not know it.
    const titled = { ...view.data, period: { ...view.data.period, title } };
    data.push({ journey: buildJourneyPeriod(titled, summary), view: titled, scores: summary });
  }
  return { ok: true, data };
}

export type PeriodIteration = { id: string; name: string };

/** Program period (iteration) of each period, only to group the pickers; empty when it cannot be read. */
export async function loadPeriodIterations(ids: readonly string[]): Promise<Map<string, PeriodIteration>> {
  if (ids.length === 0) return new Map();
  const client = lazyClient();
  try {
    const supabase = await client();
    const periods = check(await supabase.schema("deg360").from("periods").select("id, sprint_id").in("id", [...ids])) ?? [];
    const sprintIds = [...new Set(periods.flatMap((row) => (row.sprint_id === null ? [] : [row.sprint_id])))];
    if (sprintIds.length === 0) return new Map();
    const sprints = check(await supabase.schema("ortak").from("sprints").select("id, iteration_id").in("id", sprintIds)) ?? [];
    const iterationIds = [...new Set(sprints.map((row) => row.iteration_id))];
    const iterations = check(await supabase.schema("ortak").from("iterations").select("id, name").in("id", iterationIds)) ?? [];
    const nameById = new Map(iterations.map((row) => [row.id, row.name]));
    const iterationBySprint = new Map(sprints.map((row) => [row.id, row.iteration_id]));
    return new Map(
      periods.flatMap((row) => {
        const iterationId = row.sprint_id === null ? undefined : iterationBySprint.get(row.sprint_id);
        const name = iterationId === undefined ? undefined : nameById.get(iterationId);
        return name === undefined ? [] : [[row.id, { id: String(iterationId), name }] as const];
      }),
    );
  } catch (error) {
    logTo("loadPeriodIterations")(error);
    return new Map();
  }
}

/** The signed-in user's own name for the report card; null when it cannot be read. */
export async function getMyFullName(): Promise<string | null> {
  const client = lazyClient();
  try {
    const supabase = await client();
    const { data } = await supabase.auth.getClaims();
    if (!data) return null;
    const row = check(await supabase.schema("ortak").from("users").select("name, surname").eq("id", data.claims.sub).maybeSingle());
    return `${row?.name ?? ""} ${row?.surname ?? ""}`.trim() || null;
  } catch (error) {
    logTo("getMyFullName")(error);
    return null;
  }
}
