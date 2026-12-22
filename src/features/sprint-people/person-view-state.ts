// Kişi sayfasının URL durumu (Efe, 22 Aralık 2026 revize): sekme (?sekme=) ve değerlendirme (?degerlendirme=).
// Saf: geri dönüş ve yenilemede seçim URL'den gelir. Varsayılan sekme Puanlar, varsayılan değerlendirme en son
// yayımlanan (en yüksek sıra / round).

export const PERSON_TAB_PARAM = "sekme";
/** Sonuçlar sayfasındaki ekip seçimi (team-results TEAM_PARAM ile aynı; istemci dosyası sunucu görünümünü içe almasın diye ayrı). */
export const PERSON_TEAM_PARAM = "ekip";
export const PERSON_EVALUATION_PARAM = "degerlendirme";

export const PERSON_TABS = [
  { id: "puanlar", label: "Puanlar" },
  { id: "envanter", label: "Envanter" },
  { id: "yanitlar", label: "Sorular ve cevaplar" },
] as const;
export type PersonTab = (typeof PERSON_TABS)[number]["id"];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parsePersonTab(value: string | string[] | undefined): PersonTab {
  const raw = first(value);
  return PERSON_TABS.some((tab) => tab.id === raw) ? (raw as PersonTab) : "puanlar";
}

/** URL'deki değerlendirme kişinin dönemlerinden biriyse o; değilse en yüksek sıralı (en son) dönem. */
export function pickEvaluation<T extends { periodId: string; round: number }>(
  periods: readonly T[],
  value: string | string[] | undefined,
): T | null {
  const raw = first(value);
  const fromUrl = periods.find((period) => period.periodId === raw);
  if (fromUrl) return fromUrl;
  return periods.reduce<T | null>((latest, period) => (latest === null || period.round >= latest.round ? period : latest), null);
}

export function personPageHref(
  participantId: string,
  sprintId: number,
  state: {
    tab?: PersonTab;
    periodId?: string | null;
    /** "Sorular ve cevaplar" filtreleri (answerFilterParams); yalnız o sekmede bağlantıya yazılır. */
    filters?: readonly [string, string][];
    /** Sonuçlar sayfasında seçili ekip (?ekip=); yalnız "Sonuçlara dön" için taşınır (Efe, 22 Ara). */
    teamId?: number | null;
  } = {},
): string {
  const params = new URLSearchParams({ sprint: String(sprintId) });
  if (state.teamId != null) params.set(PERSON_TEAM_PARAM, String(state.teamId));
  if (state.tab && state.tab !== "puanlar") params.set(PERSON_TAB_PARAM, state.tab);
  if (state.periodId) params.set(PERSON_EVALUATION_PARAM, state.periodId);
  if (state.tab === "yanitlar") for (const [key, value] of state.filters ?? []) params.set(key, value);
  return `/sonuclar/ekipler/kisi/${encodeURIComponent(participantId)}?${params.toString()}`;
}

/** Seçicide değerlendirmenin adı: başlıktaki ekip adı atılır ("Divizyon Günlüğü · Sprint 1 ara değerlendirme" → "Sprint 1 ara değerlendirme"). */
export function evaluationLabel(title: string, teamName: string): string {
  const parts = title.split(" · ").map((part) => part.trim()).filter(Boolean);
  const kept = parts.filter((part) => part.toLocaleLowerCase("tr") !== teamName.trim().toLocaleLowerCase("tr"));
  return (kept.length > 0 ? kept : parts).join(" · ") || title;
}

/** Sprint genel puanı (kişi bazında): kişinin sprintteki değerlendirmelerinin kayıtlı genel puanlarının ortalaması. */
export function personSprintAverage(overalls: readonly (number | null)[]): number | null {
  const values = overalls.filter((value): value is number => value !== null && Number.isFinite(value));
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}
