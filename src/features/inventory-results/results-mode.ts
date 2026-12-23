// Sonuçlar sayfasının iki görünümü (Efe, 22 Aralık 2026): "Sprint sonuçları" ve "Envanter sonuçları", iki görünümde
// ortak Dönem → Sprint → Ekip seçicileri. Efe (23 Ara): üstteki sekme barı kalktı.
// Durum URL'dedir: ?gorunum=envanter (sprint görünümü varsayılan), ?iterasyon=<ortak.iterations.id>,
// ?sprint=<ortak.sprints.id> ve ?ekip=<ortak.squads.id> iki görünümde ortaktır. Sprint seçiliyse dönem sprintinkidir;
// sprint yoksa dönemin en son yayımlanan sprinti. Ekip yoksa "Tüm ekipler" (program geneli).
export const RESULTS_MODE_PARAM = "gorunum";
export const INVENTORY_ITERATION_PARAM = "iterasyon";
export const RESULTS_SPRINT_PARAM = "sprint";
export const RESULTS_TEAM_PARAM = "ekip";

export type ResultsMode = "sprint" | "envanter";

/** Görünümlerin adı (sayfa başlığı). */
export const RESULTS_MODES: readonly { id: ResultsMode; label: string }[] = [
  { id: "sprint", label: "Sprint Sonuçları" },
  { id: "envanter", label: "Envanter Sonuçları" },
];

/** Ekip seçicinin ilk seçeneği: sprintin bütün ekipleri (program geneli). */
export const ALL_TEAMS_ID = "tum";
export const ALL_TEAMS_LABEL = "Tüm ekipler";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function resultsModeLabel(mode: ResultsMode): string {
  return RESULTS_MODES.find((item) => item.id === mode)?.label ?? RESULTS_MODES[0].label;
}

export function parseResultsMode(value: string | string[] | undefined): ResultsMode {
  return first(value) === "envanter" ? "envanter" : "sprint";
}

/** Pozitif tam sayı kimlik (iterasyon, sprint ya da ekip); değilse null. */
export function parsePositiveId(value: string | string[] | undefined): number | null {
  const raw = first(value)?.trim() ?? "";
  if (!/^\d{1,15}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

export const parseInventoryIteration = parsePositiveId;

const BASE = "/sonuclar/ekipler";

export type ResultsScopeState = {
  iterationId?: number | null;
  sprintId?: number | null;
  teamId?: number | null;
  /** Görünüme özel parametreler (ör. sekme). */
  extra?: readonly [string, string][];
};

/** Görünüm bağlantısı; seçili dönem, sprint ve ekip iki görünümde de korunur. */
export function resultsModeHref(mode: ResultsMode, state: ResultsScopeState = {}): string {
  const params = new URLSearchParams();
  if (mode === "envanter") params.set(RESULTS_MODE_PARAM, "envanter");
  if (state.iterationId) params.set(INVENTORY_ITERATION_PARAM, String(state.iterationId));
  if (state.sprintId) params.set(RESULTS_SPRINT_PARAM, String(state.sprintId));
  if (state.teamId) params.set(RESULTS_TEAM_PARAM, String(state.teamId));
  for (const [key, value] of state.extra ?? []) params.set(key, value);
  const query = params.toString();
  return query ? `${BASE}?${query}` : BASE;
}

/** Envanter görünümü bağlantısı. */
export function inventoryScopeHref(state: Omit<ResultsScopeState, "extra"> = {}): string {
  return resultsModeHref("envanter", state);
}

/**
 * Gösterilecek sprint: geçerli ?sprint= (dönemi tutuyorsa) ya da dönemin (dönem yoksa programın) en son yayımlanan
 * sprinti. sprints yeniden eskiye sıralıdır.
 */
export function resolveSprint<T extends { id: number; iterationId: number | null }>(
  sprints: readonly T[],
  input: { sprintId: number | null; iterationId: number | null },
): T | null {
  const bySprint = sprints.find((sprint) => sprint.id === input.sprintId);
  if (bySprint && (input.iterationId === null || bySprint.iterationId === input.iterationId)) return bySprint;
  const inIteration =
    input.iterationId === null ? sprints[0] : sprints.find((sprint) => sprint.iterationId === input.iterationId);
  return inIteration ?? null;
}

/** ?ekip= seçili sprintte yayımlanmış ekiplerdense o; değilse null ("Tüm ekipler"). */
export function resolveTeam(teamIds: readonly number[], teamId: number | null): number | null {
  return teamId !== null && teamIds.includes(teamId) ? teamId : null;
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
