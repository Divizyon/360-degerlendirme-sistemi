// Loads the growth comparison page: access check, rows, then the pure calculations.
// The Supabase reads are injected (data.ts), so every rule here is tested without a database.
import type { ActionResult } from "@/lib/action-result";

import {
  buildComparison,
  type CompetencyName,
  type CompetencyScoreRow,
  type GrowthComparison,
  type TypeScoreRow,
} from "./comparison";
import { buildGrowthDataset, personSprintScores, type GrowthDataset, type GrowthRows } from "./dataset";
import { buildGrowthHome, type GrowthHome } from "./growth-home";
import { parseGrowthParams, resolveSelection, sidePeriodIds, type ComparisonKind, type GrowthSearchParams } from "./selection";

export const GROWTH_MESSAGES = {
  loadFailed: "Karşılaştırma verisi yüklenemedi. Lütfen tekrar dene.",
} as const;

export type GrowthOptions = {
  iterations: { id: number; name: string }[];
  sprints: { id: number; name: string; iterationId: number; iterationName: string }[];
  teams: { id: number; name: string }[];
  /** sprintIds: the sprints the person has a result in. */
  people: { id: string; name: string; sprintIds: number[] }[];
};

export type GrowthPageData =
  | { view: "home"; home: GrowthHome }
  /** comparison null: nothing is published for this kind yet. */
  | { view: "comparison"; kind: ComparisonKind; options: GrowthOptions; comparison: GrowthComparison | null };

export interface LoadGrowthDeps {
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /** Published periods with their scores; no competency detail. */
  readRows(): Promise<GrowthRows>;
  /** participantIds null: everyone in the periods. */
  readCompetencyScores(periodIds: readonly string[], participantIds: readonly string[] | null): Promise<CompetencyScoreRow[]>;
  readTypeScores(periodIds: readonly string[], participantIds: readonly string[] | null): Promise<TypeScoreRow[]>;
  readCompetencies(ids: readonly string[]): Promise<CompetencyName[]>;
  now(): Date;
  logError(error: unknown): void;
}

function toOptions(dataset: GrowthDataset): GrowthOptions {
  return {
    iterations: dataset.iterations.map(({ id, name }) => ({ id, name })),
    sprints: dataset.sprints.map(({ id, name, iterationId, iterationName }) => ({ id, name, iterationId, iterationName })),
    teams: dataset.teams.map(({ id, name }) => ({ id, name })),
    people: dataset.people.map(({ id, name }) => ({
      id,
      name,
      sprintIds: personSprintScores(dataset, id).map((row) => row.sprintId),
    })),
  };
}

export async function loadGrowthPage(
  searchParams: GrowthSearchParams,
  deps: LoadGrowthDeps,
): Promise<ActionResult<GrowthPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const params = parseGrowthParams(searchParams);
    const dataset = buildGrowthDataset(await deps.readRows());
    if (params.tur === undefined) {
      return { ok: true, data: { view: "home", home: buildGrowthHome(dataset, deps.now()) } };
    }

    const kind = params.tur;
    const options = toOptions(dataset);
    const selection = resolveSelection(kind, params, dataset);
    if (!selection) return { ok: true, data: { view: "comparison", kind, options, comparison: null } };

    const { first, second } = selection;
    const people =
      first.kind === "katilimci" && second.kind === "katilimci"
        ? [...new Set([first.participantId, second.participantId])]
        : null;
    const sideIds = [...new Set([...sidePeriodIds(first, dataset), ...sidePeriodIds(second, dataset)])];
    // A person's journey needs the competency scores of all their sprints, not only the compared two.
    const competencyPeriodIds =
      people === null
        ? sideIds
        : [...new Set(dataset.scores.filter((row) => people.includes(row.participantId)).map((row) => row.periodId))];

    const [competencyScores, typeScores] = await Promise.all([
      deps.readCompetencyScores(competencyPeriodIds, people),
      deps.readTypeScores(sideIds, people),
    ]);
    const competencies = await deps.readCompetencies([...new Set(competencyScores.map((row) => row.competencyId))]);

    return {
      ok: true,
      data: {
        view: "comparison",
        kind,
        options,
        comparison: buildComparison(selection, dataset, { competencyScores, typeScores, competencies }),
      },
    };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: GROWTH_MESSAGES.loadFailed };
  }
}
