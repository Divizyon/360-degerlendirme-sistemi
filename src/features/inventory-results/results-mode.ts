// Sonuçlar sayfasının üst barı (Efe, 22 Aralık 2026): "Sprint sonuçları" | "Envanter sonuçları" ve iki görünümde ortak
// sprint seçici. Durum URL'dedir: ?gorunum=envanter (sprint görünümü varsayılan), ?sprint=<id> iki görünümde ortaktır
// ve görünüm değişince korunur. Envanterde sprint yoksa "Tüm sprintler · program geneli" demektir; iterasyon
// sprintten türetilir (sprint yoksa ?iterasyon= ya da en yeni iterasyon; eski bağlantılar için okunur, seçici yok).
export const RESULTS_MODE_PARAM = "gorunum";
export const INVENTORY_ITERATION_PARAM = "iterasyon";
export const RESULTS_SPRINT_PARAM = "sprint";

export type ResultsMode = "sprint" | "envanter";

export const RESULTS_MODES: readonly { id: ResultsMode; label: string }[] = [
  { id: "sprint", label: "Sprint sonuçları" },
  { id: "envanter", label: "Envanter sonuçları" },
];

/** Envanter görünümünde sprint seçicinin ilk seçeneği: bütün sprintler (iterasyonun program geneli). */
export const ALL_SPRINTS_ID = "tum";
export const ALL_SPRINTS_LABEL = "Tüm sprintler · program geneli";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseResultsMode(value: string | string[] | undefined): ResultsMode {
  return first(value) === "envanter" ? "envanter" : "sprint";
}

/** Pozitif tam sayı kimlik (iterasyon ya da sprint); değilse null. */
export function parsePositiveId(value: string | string[] | undefined): number | null {
  const raw = first(value)?.trim() ?? "";
  if (!/^\d{1,15}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

export const parseInventoryIteration = parsePositiveId;

const BASE = "/sonuclar/ekipler";

/** Görünüm bağlantısı; seçili sprint iki görünümde de korunur. Envanterde sprint yoksa iterasyon (biliniyorsa) taşınır. */
export function resultsModeHref(
  mode: ResultsMode,
  state: { sprintId?: number | null; iterationId?: number | null } = {},
): string {
  const params = new URLSearchParams();
  if (mode === "envanter") params.set(RESULTS_MODE_PARAM, "envanter");
  if (state.sprintId) params.set(RESULTS_SPRINT_PARAM, String(state.sprintId));
  else if (mode === "envanter" && state.iterationId) params.set(INVENTORY_ITERATION_PARAM, String(state.iterationId));
  const query = params.toString();
  return query ? `${BASE}?${query}` : BASE;
}

/** Envanter görünümü; sprint null ise "Tüm sprintler · program geneli". */
export function inventorySprintHref(sprintId: number | null, iterationId?: number | null): string {
  return resultsModeHref("envanter", { sprintId, iterationId });
}

const LEGACY_PARAMS = ["iterasyon", "squad", "katilimci", "sekme", "bolum", "durum"] as const;

/** Eski /sonuclar/baslangic-envanteri adresinin yeni yeri; parametreler (iterasyon, squad, katılımcı, sekme, cevap filtreleri) korunur. */
export function legacyInventoryRedirect(params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams({ [RESULTS_MODE_PARAM]: "envanter" });
  for (const key of LEGACY_PARAMS) {
    const value = first(params[key]);
    if (value) query.set(key, value);
  }
  return `${BASE}?${query.toString()}`;
}
