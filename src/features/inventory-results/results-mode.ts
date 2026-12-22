// Sonuçlar sayfasının üst barı (Efe, 22 Aralık 2026): "Sprint sonuçları" | "Envanter sonuçları" ve iki görünümde ortak
// Dönem → Sprint seçicileri. Durum URL'dedir: ?gorunum=envanter (sprint görünümü varsayılan), ?iterasyon=<id> (dönem)
// ve ?sprint=<id> iki görünümde ortaktır ve görünüm değişince korunur. Sprint seçiliyse dönem sprintinkidir.
// Sprint yoksa: sprint görünümünde dönemin en son yayımlanan sprinti, envanterde "Tüm sprintler · program geneli".
export const RESULTS_MODE_PARAM = "gorunum";
export const INVENTORY_ITERATION_PARAM = "iterasyon";
export const RESULTS_SPRINT_PARAM = "sprint";

export type ResultsMode = "sprint" | "envanter";

export const RESULTS_MODES: readonly { id: ResultsMode; label: string }[] = [
  { id: "sprint", label: "Sprint sonuçları" },
  { id: "envanter", label: "Envanter sonuçları" },
];

/** Envanter görünümünde sprint seçicinin ilk seçeneği: dönemin bütün sprintleri (program geneli). */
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

/** Görünüm bağlantısı; seçili dönem ve sprint iki görünümde de korunur. extra: görünüme özel parametreler (ör. sekme). */
export function resultsModeHref(
  mode: ResultsMode,
  state: { sprintId?: number | null; iterationId?: number | null; extra?: readonly [string, string][] } = {},
): string {
  const params = new URLSearchParams();
  if (mode === "envanter") params.set(RESULTS_MODE_PARAM, "envanter");
  if (state.iterationId) params.set(INVENTORY_ITERATION_PARAM, String(state.iterationId));
  if (state.sprintId) params.set(RESULTS_SPRINT_PARAM, String(state.sprintId));
  for (const [key, value] of state.extra ?? []) params.set(key, value);
  const query = params.toString();
  return query ? `${BASE}?${query}` : BASE;
}

/** Envanter görünümü; sprint null ise dönemin "Tüm sprintler · program geneli". */
export function inventorySprintHref(sprintId: number | null, iterationId?: number | null): string {
  return resultsModeHref("envanter", { sprintId, iterationId });
}

/**
 * Gösterilecek sprint: geçerli ?sprint= (dönemi tutuyorsa) ya da sprint görünümünde dönemin (dönem yoksa programın)
 * en son yayımlanan sprinti. sprints yeniden eskiye sıralıdır. Envanterde sprint yoksa null ("Tüm sprintler").
 */
export function resolveSprint<T extends { id: number; iterationId: number | null }>(
  sprints: readonly T[],
  input: { sprintId: number | null; iterationId: number | null; mode: ResultsMode },
): T | null {
  const bySprint = sprints.find((sprint) => sprint.id === input.sprintId);
  if (bySprint && (input.iterationId === null || bySprint.iterationId === input.iterationId)) return bySprint;
  if (input.mode === "envanter") return null;
  const inIteration =
    input.iterationId === null ? sprints[0] : sprints.find((sprint) => sprint.iterationId === input.iterationId);
  return inIteration ?? null;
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
