import { z } from "zod";

import { INVENTORY_TABS, type AnswerStatus, type InventoryQuery, type InventoryTab } from "./inventory-results";

/** URL parameters of the page. The URL is visible, so the names are Turkish. */
export const ITERATION_PARAM = "iterasyon";
export const SQUAD_PARAM = "squad";
export const SPRINT_PARAM = "sprint";
export const PARTICIPANT_PARAM = "katilimci";
export const TAB_PARAM = "sekme";

/**
 * Address of the inventory results (Efe, 22 Dec 2026): the old /sonuclar/baslangic-envanteri page moved into the
 * Results page as its "Envanter sonuçları" view; this participant detail opens there with ?gorunum=envanter&katilimci=.
 * The old address redirects here.
 */
export const INVENTORY_RESULTS_PATH = "/sonuclar/ekipler";
/** View parameter of the Results page (same as inventory-results/results-mode.ts). */
export const VIEW_PARAM = "gorunum";
export const VIEW_VALUE = "envanter";

/** Tab value in the URL. */
export const TAB_SLUGS: Record<InventoryTab, string> = {
  baseline: "baslangic",
  end: "bitis",
  answers: "cevaplar",
};

type SearchParams = Record<string, string | string[] | undefined>;

const idSchema = z.coerce.number().int().positive();

/** The chosen filters and tab; a missing, repeated or invalid value is null (the page picks the default). */
export function parseInventoryQuery(params: SearchParams): InventoryQuery {
  const iteration = idSchema.safeParse(single(params[ITERATION_PARAM]));
  const squad = idSchema.safeParse(single(params[SQUAD_PARAM]));
  const sprint = idSchema.safeParse(single(params[SPRINT_PARAM]));
  const participant = z.guid().safeParse(single(params[PARTICIPANT_PARAM]));
  const tab = INVENTORY_TABS.find((value) => TAB_SLUGS[value] === single(params[TAB_PARAM]));
  return {
    iterationId: iteration.success ? iteration.data : null,
    squadId: squad.success ? squad.data : null,
    ...(sprint.success ? { sprintId: sprint.data } : {}),
    participantId: participant.success ? participant.data : null,
    tab: tab ?? "baseline",
  };
}

/** Address of the page with these choices; the default tab is left out. */
export function inventoryResultsHref(query: InventoryQuery, tab: InventoryTab = query.tab): string {
  const params = new URLSearchParams({ [VIEW_PARAM]: VIEW_VALUE });
  if (query.iterationId !== null) params.set(ITERATION_PARAM, String(query.iterationId));
  if (query.squadId !== null) params.set(SQUAD_PARAM, String(query.squadId));
  if (query.sprintId != null) params.set(SPRINT_PARAM, String(query.sprintId));
  if (query.participantId !== null) params.set(PARTICIPANT_PARAM, query.participantId);
  if (tab !== "baseline") params.set(TAB_PARAM, TAB_SLUGS[tab]);
  return `${INVENTORY_RESULTS_PATH}?${params.toString()}`;
}

/** Filters of the raw answers tab. */
export const SECTION_PARAM = "bolum";
export const STATUS_PARAM = "durum";

export const STATUS_SLUGS: Record<AnswerStatus, string> = {
  scored: "puanlandi",
  missing: "eksik",
  poDecision: "po-karari",
  unscoredQuestion: "puanlanmayan-soru",
  unscoredSection: "puanlanmayan-bolum",
};

export type AnswerFilter = { section: string | null; status: AnswerStatus | null };

export function parseAnswerFilter(params: SearchParams): AnswerFilter {
  const slug = single(params[STATUS_PARAM]);
  const status = (Object.keys(STATUS_SLUGS) as AnswerStatus[]).find((key) => STATUS_SLUGS[key] === slug);
  return { section: single(params[SECTION_PARAM]) ?? null, status: status ?? null };
}

function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}
