// US 3.3.5 – server-only data for "/sonuclarim/gelisim". Reuses Ahmet's
// US 3.2.2 loaders (my-results-data.ts), so role checks, publication checks and
// threshold masking are exactly the same as on the single period pages.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { RELATIONS, type Relation } from "./calculate-results";
import type { MyResultPeriodListItem } from "./load-my-results";
import {
  buildMyCompetencyProgress,
  MAX_PROGRESS_PERIODS,
  type MyCompetencyProgress,
} from "./my-competency-progress";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";

export type MyProgressPageData = {
  /** Periods that can be chosen, newest first. */
  periods: MyResultPeriodListItem[];
  /** Valid selected ids (in `periods`), oldest first. */
  selectedIds: string[];
  relation: Relation;
  /** Null until two to five periods are chosen. */
  progress: MyCompetencyProgress | null;
  /** True when fewer than two published periods exist. */
  notEnoughPeriods: boolean;
  /** True when more than MAX_PROGRESS_PERIODS periods were chosen. */
  tooManySelected: boolean;
};

export const DEFAULT_PROGRESS_RELATION: Relation = "self";

const periodIdSchema = z.guid();
const relationSchema = z.enum(RELATIONS);

/**
 * The periods the participant can choose from.
 * TODO(US-3.3.5): Başlangıç Envanteri. get_my_results has no baseline inventory
 * scores; the Tech Lead will add a participant function in divizyon-veri
 * (Slack, 9 Dec). Once it is merged, regenerate database.ts with the Supabase CLI
 * and add the baseline point here (not get_period_scores: it returns everyone's).
 */
function loadProgressPeriodOptions(): Promise<ActionResult<MyResultPeriodListItem[]>> {
  return getMyResultPeriodsData();
}

/** Reads the chosen periods and relation from the query, for the signed-in participant only. */
export async function getMyProgressData(
  periodIds: unknown,
  relation: unknown,
): Promise<ActionResult<MyProgressPageData>> {
  const periodsResult = await loadProgressPeriodOptions();
  if (!periodsResult.ok) return periodsResult;
  const periods = periodsResult.data;

  const parsedRelation = relationSchema.safeParse(relation);
  const empty: MyProgressPageData = {
    periods,
    selectedIds: [],
    relation: parsedRelation.success ? parsedRelation.data : DEFAULT_PROGRESS_RELATION,
    progress: null,
    notEnoughPeriods: false,
    tooManySelected: false,
  };
  if (periods.length < 2) return { ok: true, data: { ...empty, notEnoughPeriods: true } };

  // The list is newest first; its position gives the date order. Unknown,
  // broken or repeated ids are dropped (AC5: only the user's own periods).
  const position = new Map(periods.map((period, index) => [period.id, index]));
  const raw = Array.isArray(periodIds) ? periodIds : periodIds === undefined ? [] : [periodIds];
  const selectedIds = [
    ...new Set(
      raw.flatMap((value) => {
        const parsed = periodIdSchema.safeParse(value);
        return parsed.success && position.has(parsed.data) ? [parsed.data] : [];
      }),
    ),
  ].sort((a, b) => (position.get(b) ?? 0) - (position.get(a) ?? 0));

  const selected = { ...empty, selectedIds };
  if (selectedIds.length > MAX_PROGRESS_PERIODS) {
    return { ok: true, data: { ...selected, tooManySelected: true } };
  }
  if (selectedIds.length < 2) return { ok: true, data: selected };

  const results = await Promise.all(selectedIds.map((id) => getMyPeriodResultsData(id)));
  const views = [];
  for (const result of results) {
    if (!result.ok) return result;
    views.push(result.data);
  }

  return {
    ok: true,
    data: { ...selected, progress: buildMyCompetencyProgress(views, selected.relation) },
  };
}
