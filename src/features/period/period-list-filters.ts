// Filters of the period list, read from the address bar (US 1.1.2 AC3).
// Example: /donemler?sprint=12&team=3&status=active
// A wrong or empty parameter is not an error: that filter is simply ignored.

import { z } from "zod";

import { PERIOD_DISPLAY_STATUSES, type PeriodDisplayStatus } from "@/lib/status-labels";

import { isPositiveIntegerText } from "./schemas";

export const PERIOD_LIST_PATH = "/donemler";
/** "Değerlendirme oluştur": the new evaluation period wizard. */
export const NEW_PERIOD_PATH = `${PERIOD_LIST_PATH}/yeni`;
/** "Sprintten bağımsız form gönder" (026 EK 4): the wizard on an inventory source. */
export const NEW_STANDALONE_PERIOD_PATH = `${NEW_PERIOD_PATH}?kaynak=bagimsiz`;

export const PERIOD_LIST_VIEWS = ["kart", "tablo"] as const;
export type PeriodListView = (typeof PERIOD_LIST_VIEWS)[number];
export const DEFAULT_PERIOD_LIST_VIEW: PeriodListView = "kart";

export type PeriodListFilters = {
  iterationId?: number;
  sprintId?: number;
  teamId?: number;
  status?: PeriodDisplayStatus;
};

/** What Next.js gives a page as `searchParams` (after awaiting it). */
export type SearchParams = Record<string, string | string[] | undefined>;

const idParam = z
  .string()
  .trim()
  .refine(isPositiveIntegerText)
  .transform((value) => Number(value));

const statusParam = z.enum(PERIOD_DISPLAY_STATUSES);
const viewParam = z.enum(PERIOD_LIST_VIEWS);

/**
 * Reads the filters. A repeated parameter (`?status=a&status=b`) uses its
 * first value, the same as `URLSearchParams.get`.
 */
export function parsePeriodListFilters(params: SearchParams): PeriodListFilters {
  const filters: PeriodListFilters = {};

  const donem = idParam.safeParse(first(params.donem));
  if (donem.success) filters.iterationId = donem.data;

  const sprint = idParam.safeParse(first(params.sprint));
  if (sprint.success) filters.sprintId = sprint.data;

  const team = idParam.safeParse(first(params.team));
  if (team.success) filters.teamId = team.data;

  const status = statusParam.safeParse(first(params.status));
  if (status.success) filters.status = status.data;

  return filters;
}

/** Reads `gorunum=kart|tablo` from the address bar, defaulting to `"kart"`. */
export function parsePeriodListView(params: SearchParams): PeriodListView {
  const view = viewParam.safeParse(first(params.gorunum));
  return view.success ? view.data : DEFAULT_PERIOD_LIST_VIEW;
}

export function hasPeriodListFilters(filters: PeriodListFilters): boolean {
  return (
    filters.sprintId !== undefined ||
    filters.teamId !== undefined ||
    filters.status !== undefined
  );
}

/** Link to the list with the given filters, e.g. "/donemler?sprint=12&team=3". */
export function periodListHref(filters: {
  iterationId?: number | string;
  sprintId?: number | string;
  teamId?: number | string;
  status?: PeriodDisplayStatus;
  query?: string;
  view?: PeriodListView;
}): string {
  const query = new URLSearchParams();
  if (filters.iterationId !== undefined && filters.iterationId !== "") {
    query.set("donem", String(filters.iterationId));
  }
  if (filters.sprintId !== undefined && filters.sprintId !== "") {
    query.set("sprint", String(filters.sprintId));
  }
  if (filters.teamId !== undefined && filters.teamId !== "") {
    query.set("team", String(filters.teamId));
  }
  if (filters.status !== undefined) query.set("status", filters.status);
  const trimmedQuery = filters.query?.trim();
  if (trimmedQuery) query.set("q", trimmedQuery);
  if (filters.view !== undefined && filters.view !== DEFAULT_PERIOD_LIST_VIEW) {
    query.set("gorunum", filters.view);
  }

  const text = query.toString();
  return text ? `${PERIOD_LIST_PATH}?${text}` : PERIOD_LIST_PATH;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
