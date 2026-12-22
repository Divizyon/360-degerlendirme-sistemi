// Sonuçlar sayfasının üst seçimi (Efe, 22 Aralık 2026): "Sprint sonuçları" (bugünkü içerik) | "Envanter sonuçları".
// Durum URL'dedir: ?gorunum=envanter; envanter görünümünde iterasyon ?iterasyon=<id>. Sprint görünümü varsayılandır.
export const RESULTS_MODE_PARAM = "gorunum";
export const INVENTORY_ITERATION_PARAM = "iterasyon";

export type ResultsMode = "sprint" | "envanter";

export const RESULTS_MODES: readonly { id: ResultsMode; label: string }[] = [
  { id: "sprint", label: "Sprint sonuçları" },
  { id: "envanter", label: "Envanter sonuçları" },
];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseResultsMode(value: string | string[] | undefined): ResultsMode {
  return first(value) === "envanter" ? "envanter" : "sprint";
}

/** Pozitif tam sayı iterasyon kimliği; değilse null (en yeni iterasyon seçilir). */
export function parseInventoryIteration(value: string | string[] | undefined): number | null {
  const raw = first(value)?.trim() ?? "";
  if (!/^\d{1,15}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

const BASE = "/sonuclar/ekipler";

/**
 * Üst seçimin bağlantıları. Sprint görünümüne dönerken seçili sprint korunur; envanter görünümüne geçerken
 * seçili iterasyon (biliniyorsa) taşınır.
 */
export function resultsModeHref(
  mode: ResultsMode,
  state: { sprintId?: number | null; iterationId?: number | null } = {},
): string {
  const params = new URLSearchParams();
  if (mode === "envanter") {
    params.set(RESULTS_MODE_PARAM, "envanter");
    if (state.iterationId) params.set(INVENTORY_ITERATION_PARAM, String(state.iterationId));
  } else if (state.sprintId) {
    params.set("sprint", String(state.sprintId));
  }
  const query = params.toString();
  return query ? `${BASE}?${query}` : BASE;
}

export function inventoryIterationHref(iterationId: number): string {
  return resultsModeHref("envanter", { iterationId });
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
