// Katılımcının Değerlendirmelerim sayfası: formlar döneme göre toplanır, URL'deki ?donem= ile biri seçilir. Saf kod.
import type { AssignedEvaluationItem, TaskRelation } from "./assigned-evaluations";
import { filterCurrentTasks, type StatusFilter } from "./current-status-filter";
import { groupPastPeriods, PAST_PERIOD_PARAM, type PastPeriod } from "./past-periods";

export type TaskPeriod = PastPeriod & { isOpen: boolean };

const canFill = (item: AssignedEvaluationItem) => item.status === "assigned" || item.status === "draft";

/**
 * Açık dönemler önce (doldurulacak formu olan ve en erken kapanan en üstte), sonra kapananlar yeniden eskiye.
 * İlk dönem sayfanın varsayılanıdır; Genel bakış da aynı dönemi özetler (participant-overview/overview.ts).
 */
export function buildTaskPeriods(items: readonly AssignedEvaluationItem[]): TaskPeriod[] {
  const open = groupPastPeriods(items.filter((item) => item.periodStatus === "active")).toSorted(
    (a, b) =>
      Number(b.items.some(canFill)) - Number(a.items.some(canFill)) || Date.parse(a.endsAt) - Date.parse(b.endsAt),
  );
  const closed = groupPastPeriods(items.filter((item) => item.periodStatus !== "active"));
  return [
    ...open.map((period) => ({ ...period, isOpen: true })),
    ...closed.map((period) => ({ ...period, isOpen: false })),
  ];
}

/** Mentorun varsayılanı: doldurulacak formu en çok olan açık dönem; eşitlikte listede önce gelen. */
export function busiestOpenPeriod(periods: readonly TaskPeriod[]): TaskPeriod | null {
  const waiting = (period: TaskPeriod) => period.items.filter(canFill).length;
  return periods
    .filter((period) => period.isOpen)
    .reduce<TaskPeriod | null>((best, period) => (best && waiting(best) >= waiting(period) ? best : period), null);
}

/** URL'deki dönem listedeyse o, değilse verilen varsayılan, o da yoksa ilki; bozuk değer hata vermez. */
export function selectTaskPeriod(
  periods: readonly TaskPeriod[],
  param: string | string[] | null | undefined,
  fallback: TaskPeriod | null = null,
): TaskPeriod | null {
  return periods.find((period) => period.periodId === param) ?? fallback ?? periods[0] ?? null;
}

export function taskPeriodHref(periodId: string): string {
  return `/degerlendirmelerim?${new URLSearchParams({ [PAST_PERIOD_PARAM]: periodId }).toString()}`;
}

/** Kartta görünen ad; kişinin kendi formunda "Öz değerlendirme". */
export function taskName(item: Pick<AssignedEvaluationItem, "relation" | "rateeName">): string {
  return item.relation === "self" ? "Öz değerlendirme" : item.rateeName;
}

export function filterTasks(
  items: readonly AssignedEvaluationItem[],
  { status, relation, search }: { status: StatusFilter; relation: TaskRelation | ""; search: string },
): AssignedEvaluationItem[] {
  const wanted = search.trim().toLocaleLowerCase("tr");
  return filterCurrentTasks(items, status).filter(
    (item) =>
      (relation === "" || item.relation === relation) &&
      (wanted === "" || `${item.rateeName} ${taskName(item)}`.toLocaleLowerCase("tr").includes(wanted)),
  );
}
