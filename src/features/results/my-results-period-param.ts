// Period switch on "/sonuclarim" (prototype `ksonuc` header): which published
// period is shown. Pure: no React or database imports.
import type { MyResultPeriodListItem } from "./load-my-results";

/** URL parameter for the selected period. The URL is visible to users, so the name is Turkish. */
export const MY_RESULTS_PERIOD_PARAM = "donem";

/**
 * The period to show: the one in the URL if it is one of the user's published
 * periods, otherwise the newest (periods come newest first). A broken or
 * foreign id never selects anything outside the list. Null when there is none.
 */
export function selectMyResultsPeriod(
  periods: readonly MyResultPeriodListItem[],
  param: string | string[] | undefined,
): MyResultPeriodListItem | null {
  const wanted = typeof param === "string" ? param : undefined;
  return periods.find((period) => period.id === wanted) ?? periods[0] ?? null;
}

/** Link to "/sonuclarim" with this period selected, when the caller does not have the list. */
export function myResultsPeriodLink(periodId: string): string {
  return `/sonuclarim?${new URLSearchParams({ [MY_RESULTS_PERIOD_PARAM]: periodId }).toString()}`;
}

/** Link to "/sonuclarim" with one period selected; the newest needs no parameter. */
export function myResultsPeriodHref(
  periods: readonly MyResultPeriodListItem[],
  periodId: string,
): string {
  if (periods[0]?.id === periodId) return "/sonuclarim";
  return `/sonuclarim?${new URLSearchParams({ [MY_RESULTS_PERIOD_PARAM]: periodId }).toString()}`;
}
