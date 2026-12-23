// US 3.3.5 – server-only data for "/sonuclarim/gelisim". Reuses Ahmet's
// US 3.2.2 loaders (my-results-data.ts), so role checks, publication checks and
// threshold masking are exactly the same as on the single period pages.
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { RELATIONS, type Relation } from "./calculate-results";
import { RESULT_MESSAGES } from "./messages";
import type { MyPeriodResultView, MyResultPeriodListItem } from "./load-my-results";
import {
  type BaselineCompetencyScore,
  buildBaselineInventoryView,
  orderByPeriodEnd,
  pickBaselinePeriodId,
  withBaselineOption,
} from "./my-baseline-inventory";
import {
  buildMyCompetencyProgress,
  MAX_PROGRESS_PERIODS,
  type MyCompetencyProgress,
} from "./my-competency-progress";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";
import { check, lazyClient, logTo } from "./supabase-deps";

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

const baselineRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    competency_id: z.string(),
    avg_score: z.coerce.number().nullable(),
  }),
);
const periodDatesSchema = z.array(z.object({ id: z.string(), ends_at: z.string() }));
const competencyNamesSchema = z.array(z.object({ id: z.string(), name: z.string() }));

type Baseline = { periodId: string; rows: BaselineCompetencyScore[] } | null;

/**
 * The participant's own Başlangıç Envanteri scores (AC1), from
 * deg360.get_my_baseline_competency_scores (only auth.uid()'s rows of a published
 * inventory period). Called only after the period list has checked the role.
 * Null when there are none; a read error is logged and treated as none, so the
 * page still works with the result periods.
 */
async function loadMyBaseline(): Promise<Baseline> {
  const supabase = lazyClient();
  try {
    const deg360 = (await supabase()).schema("deg360");
    const rows = baselineRowsSchema
      .parse(check(await deg360.rpc("get_my_baseline_competency_scores")) ?? [])
      .map((row) => ({ periodId: row.period_id, competencyId: row.competency_id, score: row.avg_score }));
    const ids = [...new Set(rows.map((row) => row.periodId))];
    if (ids.length === 0) return null;
    const dates =
      ids.length > 1
        ? periodDatesSchema
            .parse(check(await deg360.from("periods").select("id, ends_at").in("id", ids)) ?? [])
            .map((period) => ({ id: period.id, endsAt: period.ends_at }))
        : [];
    const periodId = pickBaselinePeriodId(rows, dates);
    return periodId === null ? null : { periodId, rows };
  } catch (error) {
    logTo("loadMyBaseline")(error);
    return null;
  }
}

async function loadBaselineView(baseline: NonNullable<Baseline>, relation: Relation) {
  const supabase = lazyClient();
  const ids = [...new Set(baseline.rows.map((row) => row.competencyId))];
  const names = competencyNamesSchema.parse(
    check(await (await supabase()).schema("deg360").from("competencies").select("id, name").in("id", ids)) ?? [],
  );
  return buildBaselineInventoryView(
    baseline.periodId,
    baseline.rows,
    new Map(names.map((competency) => [competency.id, competency.name])),
    relation,
  );
}

/**
 * When each listed period ended. The shared list is ordered by publication
 * (US 3.2.2), but progress needs the date order of the periods themselves (B-20).
 */
export async function loadPeriodEndDates(ids: string[]) {
  if (ids.length === 0) return [];
  const supabase = lazyClient();
  return periodDatesSchema
    .parse(
      check(await (await supabase()).schema("deg360").from("periods").select("id, ends_at").in("id", ids)) ??
        [],
    )
    .map((period) => ({ id: period.id, endsAt: period.ends_at }));
}

/**
 * The periods the participant can choose from: newest first by period end, with
 * the Başlangıç Envanteri as the oldest.
 */
async function loadProgressPeriodOptions(): Promise<
  ActionResult<{ periods: MyResultPeriodListItem[]; baseline: Baseline }>
> {
  const result = await getMyResultPeriodsData();
  if (!result.ok) return result;
  let ordered: MyResultPeriodListItem[];
  try {
    ordered = orderByPeriodEnd(result.data, await loadPeriodEndDates(result.data.map(({ id }) => id)));
  } catch (error) {
    // Without the end dates "newest − oldest" could use the wrong periods.
    logTo("loadPeriodEndDates")(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
  const baseline = await loadMyBaseline();
  return {
    ok: true,
    data: { periods: withBaselineOption(ordered, baseline?.periodId ?? null), baseline },
  };
}

/** Reads the chosen periods and relation from the query, for the signed-in participant only. */
export async function getMyProgressData(
  periodIds: unknown,
  relation: unknown,
): Promise<ActionResult<MyProgressPageData>> {
  const periodsResult = await loadProgressPeriodOptions();
  if (!periodsResult.ok) return periodsResult;
  const { periods, baseline } = periodsResult.data;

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

  // The list is newest first by period end; its position gives the date order. Unknown,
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

  const results = await Promise.all(
    selectedIds.map(async (id): Promise<ActionResult<MyPeriodResultView>> => {
      if (baseline && id === baseline.periodId) {
        try {
          return { ok: true, data: await loadBaselineView(baseline, selected.relation) };
        } catch (error) {
          logTo("loadBaselineView")(error);
          return { ok: false, message: RESULT_MESSAGES.loadFailed };
        }
      }
      return getMyPeriodResultsData(id);
    }),
  );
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
