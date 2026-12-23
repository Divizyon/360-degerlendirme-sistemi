// Which two sides are compared. The choice lives in the URL; a missing, malformed or unknown value
// falls back to a sensible default instead of an error, because a shared link can outlive its data.
import { z } from "zod";

import { GROWTH_COMPARISON_PATH } from "@/features/results/comparison-shared";

import { personSprintScores, type GrowthDataset } from "./dataset";

export const COMPARISON_KINDS = ["donem", "sprint", "katilimci"] as const;
export type ComparisonKind = (typeof COMPARISON_KINDS)[number];

export type TermSide = { kind: "donem"; iterationId: number };
/** The page offers squads only (22 Aralık); the calculation still accepts null, the whole program. */
export type SprintSide = { kind: "sprint"; sprintId: number; teamId: number | null };
export type PersonSide = { kind: "katilimci"; participantId: string; sprintId: number };
export type ComparisonSide = TermSide | SprintSide | PersonSide;

export type Selection = { kind: ComparisonKind; first: ComparisonSide; second: ComparisonSide };

export type GrowthSearchParams = Record<string, string | string[] | undefined>;

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const idParam = z.preprocess(first, z.coerce.number().int().positive().safe().optional()).catch(undefined);
const uuidParam = z.preprocess(first, z.guid().optional()).catch(undefined);

/** a/b: the term or sprint of each side; aekip/bekip: squad; akisi/bkisi: person. */
const paramsSchema = z.object({
  tur: z.preprocess(first, z.enum(COMPARISON_KINDS).optional()).catch(undefined),
  a: idParam,
  b: idParam,
  aekip: idParam,
  bekip: idParam,
  akisi: uuidParam,
  bkisi: uuidParam,
});
export type GrowthParams = z.infer<typeof paramsSchema>;

/** No `tur` means the landing page. */
export function parseGrowthParams(raw: GrowthSearchParams): GrowthParams {
  return paramsSchema.parse(raw);
}

export const GROWTH_PATH = GROWTH_COMPARISON_PATH;

export function buildGrowthHref(selection?: Selection): string {
  if (!selection) return GROWTH_PATH;
  const query = new URLSearchParams({ tur: selection.kind });
  for (const [prefix, side] of [
    ["a", selection.first],
    ["b", selection.second],
  ] as const) {
    if (side.kind === "donem") {
      query.set(prefix, String(side.iterationId));
      continue;
    }
    query.set(prefix, String(side.sprintId));
    if (side.kind === "sprint" && side.teamId !== null) query.set(`${prefix}ekip`, String(side.teamId));
    if (side.kind === "katilimci") query.set(`${prefix}kisi`, side.participantId);
  }
  return `${GROWTH_PATH}?${query}`;
}

/** Index of the chosen id; otherwise the default position from the end, clamped to the first item. */
function choose(ids: readonly number[], chosen: number | undefined, fromEnd: number): number {
  if (chosen !== undefined && ids.includes(chosen)) return chosen;
  return ids[Math.max(0, ids.length - 1 - fromEnd)];
}

/**
 * Resolves the URL to two existing sides, or null when nothing is published for this kind.
 * Defaults: the last two terms, one squad's last two sprints, or one person's first and last sprint.
 */
export function resolveSelection(kind: ComparisonKind, params: GrowthParams, dataset: GrowthDataset): Selection | null {
  if (kind === "donem") {
    const ids = dataset.iterations.map((row) => row.id);
    if (ids.length === 0) return null;
    return {
      kind,
      first: { kind, iterationId: choose(ids, params.a, 1) },
      second: { kind, iterationId: choose(ids, params.b, 0) },
    };
  }

  if (kind === "sprint") {
    const ids = dataset.sprints.map((row) => row.id);
    if (ids.length === 0) return null;
    const [firstSprint, secondSprint] = [choose(ids, params.a, 1), choose(ids, params.b, 0)];
    const known = (id: number | undefined) => dataset.teams.find((row) => row.id === id)?.id;
    const hasResult = (teamId: number, sprintId: number) =>
      dataset.periods.some((period) => period.teamId === teamId && period.sprintId === sprintId);
    // One squad chosen: the same squad on the other side. None: the first one with a result in both sprints.
    const [firstTeam, secondTeam] = [known(params.aekip), known(params.bekip)];
    const fallback =
      firstTeam ??
      secondTeam ??
      (dataset.teams.find((row) => hasResult(row.id, firstSprint) && hasResult(row.id, secondSprint)) ?? dataset.teams[0]).id;
    return {
      kind,
      first: { kind, sprintId: firstSprint, teamId: firstTeam ?? fallback },
      second: { kind, sprintId: secondSprint, teamId: secondTeam ?? fallback },
    };
  }

  const known = (id: string | undefined) => dataset.people.find((person) => person.id === id)?.id;
  // Someone with two sprints makes a better first view than an arbitrary first name.
  const fallback =
    dataset.people.find((person) => personSprintScores(dataset, person.id).length > 1)?.id ?? dataset.people[0]?.id;
  const firstPerson = known(params.akisi) ?? known(params.bkisi) ?? fallback;
  const secondPerson = known(params.bkisi) ?? firstPerson;
  if (firstPerson === undefined || secondPerson === undefined) return null;
  const sprintsOf = (id: string) => personSprintScores(dataset, id).map((row) => row.sprintId);
  const firstSprints = sprintsOf(firstPerson);
  return {
    kind,
    // Same person: first vs last sprint. A sprint the person has no result in falls back too.
    first: {
      kind,
      participantId: firstPerson,
      sprintId: choose(firstSprints, params.a, firstPerson === secondPerson ? firstSprints.length - 1 : 0),
    },
    second: { kind, participantId: secondPerson, sprintId: choose(sprintsOf(secondPerson), params.b, 0) },
  };
}

/** The published periods behind a side. */
export function sidePeriodIds(side: ComparisonSide, dataset: GrowthDataset): string[] {
  if (side.kind === "donem") {
    const sprintIds = new Set(dataset.sprints.filter((row) => row.iterationId === side.iterationId).map((row) => row.id));
    return dataset.periods.filter((period) => sprintIds.has(period.sprintId)).map((period) => period.id);
  }
  if (side.kind === "sprint") {
    return dataset.periods
      .filter((period) => period.sprintId === side.sprintId && (side.teamId === null || period.teamId === side.teamId))
      .map((period) => period.id);
  }
  return [
    ...new Set(
      dataset.scores
        .filter((row) => row.participantId === side.participantId && row.sprintId === side.sprintId)
        .map((row) => row.periodId),
    ),
  ];
}
