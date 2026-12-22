// "Bu dönem" durum sekmeleri (Değerlendirmelerim, Efe rev26): Tümü · Bekliyor · Devam ediyor ·
// Tamamlandı (· Süresi geçti, yalnız öyle görev varsa). Seçim URL'de (?durum=), geçmiş dönem
// seçimiyle (?donem=) birlikte korunur. Saf: React ya da veritabanı yok.
import {
  EVALUATION_TASK_STATUS_LABELS,
  type AssignedEvaluationItem,
  type EvaluationTaskStatus,
} from "./assigned-evaluations";
import { PAST_PERIOD_PARAM } from "./past-periods";

/** Seçili durum sekmesinin URL parametresi; URL kullanıcıya göründüğü için Türkçe. */
export const STATUS_FILTER_PARAM = "durum";
/** "Bu dönem" bölümünün çapası; sekme değişince sayfa bu bölüme döner. */
export const CURRENT_TASKS_ANCHOR = "gorevler";

export type StatusFilter = "all" | EvaluationTaskStatus;

/** URL değerleri (Türkçe); "Tümü" parametresizdir. */
const STATUS_URL_VALUES: Record<EvaluationTaskStatus, string> = {
  assigned: "bekliyor",
  draft: "devam-ediyor",
  submitted: "tamamlandi",
  not_completed: "suresi-gecti",
};

/**
 * Kart sırası: yapılacaklar üstte (Bekliyor, Devam ediyor), bitenler altta. Süresi geçmiş görev
 * kilitlidir, bir şey yapılamaz; en alta gider.
 */
const STATUS_ORDER: readonly EvaluationTaskStatus[] = ["assigned", "draft", "submitted", "not_completed"];

export type StatusTab = { filter: StatusFilter; label: string; count: number };

/** Sekmeler ve sayıları. "Süresi geçti" yalnız o durumda görev varsa gösterilir. */
export function buildStatusTabs(items: readonly AssignedEvaluationItem[]): StatusTab[] {
  const count = (status: EvaluationTaskStatus) => items.filter((item) => item.status === status).length;
  const tabs: StatusTab[] = [{ filter: "all", label: "Tümü", count: items.length }];
  for (const status of ["assigned", "draft", "submitted"] as const) {
    tabs.push({ filter: status, label: EVALUATION_TASK_STATUS_LABELS[status], count: count(status) });
  }
  const expired = count("not_completed");
  if (expired > 0) {
    tabs.push({ filter: "not_completed", label: EVALUATION_TASK_STATUS_LABELS.not_completed, count: expired });
  }
  return tabs;
}

/** URL'deki ?durum= değeri gösterilen bir sekmeyse o, değilse "Tümü". Bozuk değer hata vermez. */
export function selectStatusFilter(
  tabs: readonly StatusTab[],
  param: string | string[] | undefined | null,
): StatusFilter {
  const wanted = typeof param === "string" ? param.trim() : undefined;
  const status = (Object.keys(STATUS_URL_VALUES) as EvaluationTaskStatus[]).find(
    (key) => STATUS_URL_VALUES[key] === wanted,
  );
  return status && tabs.some((tab) => tab.filter === status) ? status : "all";
}

/** Seçili sekmenin kartları; "Tümü"de durum sırasına göre (aynı durumda gelen sıra korunur). */
export function filterCurrentTasks(
  items: readonly AssignedEvaluationItem[],
  filter: StatusFilter,
): AssignedEvaluationItem[] {
  if (filter !== "all") return items.filter((item) => item.status === filter);
  return items.toSorted((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
}

/** Bir sekmeyi seçen bağlantı; URL'deki geçmiş dönem seçimi (?donem=) korunur. */
export function statusFilterHref(filter: StatusFilter, pastPeriodParam: string | null): string {
  const params = new URLSearchParams();
  if (filter !== "all") params.set(STATUS_FILTER_PARAM, STATUS_URL_VALUES[filter]);
  if (pastPeriodParam) params.set(PAST_PERIOD_PARAM, pastPeriodParam);
  const query = params.toString();
  return `/degerlendirmelerim${query ? `?${query}` : ""}#${CURRENT_TASKS_ANCHOR}`;
}

/** Geçmiş dönem bağlantısında korunacak durum parametresi; "Tümü"de yok. */
export function statusFilterQuery(filter: StatusFilter): Record<string, string> {
  return filter === "all" ? {} : { [STATUS_FILTER_PARAM]: STATUS_URL_VALUES[filter] };
}
