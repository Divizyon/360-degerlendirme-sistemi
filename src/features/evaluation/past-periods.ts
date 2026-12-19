// "Geçmiş dönemler" seçicisi (Değerlendirmelerim): geçmiş görevleri döneme göre toplar ve URL'deki
// ?donem= değerine göre birini seçer. Saf: React ya da veritabanı yok.
import type { AssignedEvaluationItem } from "./assigned-evaluations";

/** Seçili geçmiş dönemin URL parametresi; URL kullanıcıya göründüğü için Türkçe. */
export const PAST_PERIOD_PARAM = "donem";
/** Geçmiş dönemler bölümünün çapası; seçim değişince sayfa bu bölüme döner. */
export const PAST_PERIODS_ANCHOR = "gecmis-donemler";

export type PastPeriod = {
  periodId: string;
  title: string;
  startsAt: string | null;
  endsAt: string;
  items: AssignedEvaluationItem[];
};

/** Geçmiş görevleri dönemlere ayırır; en son kapanan dönem önce. Dönem içindeki sıra korunur. */
export function groupPastPeriods(past: readonly AssignedEvaluationItem[]): PastPeriod[] {
  const byId = new Map<string, PastPeriod>();
  for (const item of past) {
    const period = byId.get(item.periodId);
    if (period) period.items.push(item);
    else
      byId.set(item.periodId, {
        periodId: item.periodId,
        title: item.periodTitle,
        startsAt: item.periodStartsAt,
        endsAt: item.periodEndsAt,
        items: [item],
      });
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt) || a.title.localeCompare(b.title, "tr"));
}

/**
 * Gösterilecek geçmiş dönem: URL'deki dönem listedeyse o, değilse en son kapanan.
 * Bozuk ya da başkasına ait kimlik listedışı bir şey seçtirmez. Dönem yoksa null.
 */
export function selectPastPeriod(
  periods: readonly PastPeriod[],
  param: string | string[] | undefined | null,
): PastPeriod | null {
  const wanted = typeof param === "string" ? param.trim() : undefined;
  return periods.find((period) => period.periodId === wanted) ?? periods[0] ?? null;
}

/**
 * Bir geçmiş dönemi seçen bağlantı; en son kapanan parametresiz. Bölüm çapası korunur.
 * `keep`: sayfadaki diğer seçimler (ör. "Bu dönem" durum sekmesi, ?durum=) bağlantıda kalır.
 */
export function pastPeriodHref(
  periods: readonly PastPeriod[],
  periodId: string,
  keep: Readonly<Record<string, string>> = {},
): string {
  const params = new URLSearchParams(keep);
  if (periods[0]?.periodId !== periodId) params.set(PAST_PERIOD_PARAM, periodId);
  const query = params.toString();
  return `/degerlendirmelerim${query ? `?${query}` : ""}#${PAST_PERIODS_ANCHOR}`;
}
