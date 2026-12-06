// Filters of the period list, read from the address bar (US 1.1.2 AC3).
// Example: /donemler?sprint=12&team=3&status=active
// A wrong or empty parameter is not an error: that filter is simply ignored.

import { z } from "zod";

import { PERIOD_DISPLAY_STATUSES, type PeriodDisplayStatus } from "@/lib/status-labels";

import { isPositiveIntegerText } from "./schemas";

export const PERIOD_LIST_PATH = "/donemler";

export type PeriodListFilters = {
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

/**
 * Reads the filters. A repeated parameter (`?status=a&status=b`) uses its
 * first value, the same as `URLSearchParams.get`.
 */
export function parsePeriodListFilters(params: SearchParams): PeriodListFilters {
  const filters: PeriodListFilters = {};

  const sprint = idParam.safeParse(first(params.sprint));
  if (sprint.success) filters.sprintId = sprint.data;

  const team = idParam.safeParse(first(params.team));
  if (team.success) filters.teamId = team.data;

  const status = statusParam.safeParse(first(params.status));
  if (status.success) filters.status = status.data;

  return filters;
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
  sprintId?: number | string;
  teamId?: number | string;
  status?: PeriodDisplayStatus;
}): string {
  const query = new URLSearchParams();
  if (filters.sprintId !== undefined && filters.sprintId !== "") {
    query.set("sprint", String(filters.sprintId));
  }
  if (filters.teamId !== undefined && filters.teamId !== "") {
    query.set("team", String(filters.teamId));
  }
  if (filters.status !== undefined) query.set("status", filters.status);

  const text = query.toString();
  return text ? `${PERIOD_LIST_PATH}?${text}` : PERIOD_LIST_PATH;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
