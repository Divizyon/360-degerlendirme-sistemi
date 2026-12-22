// Growth comparison (Gelişim karşılaştırması): the published results as plain rows, and the lookups
// every calculation on the page shares. Pure: data.ts reads the rows from Supabase.
//
// Score sources (nothing is recalculated from answers here):
// - overall score of a person in a period: participant_type_scores, evaluation_type null;
// - overall score of a sprint / squad / program term: period_results, Σ total_score ÷ Σ scored_count
//   (the same rule as the sprint results page);
// - period_results leaves out people with fewer than 3 peers (sprint-total.ts). The same people are
//   left out of the per-person lists here, so the lists and the averages describe the same group.
import type { Role } from "@/lib/auth/roles";

export const GROWTH_VIEWER_ROLES = ["program_ekibi"] as const satisfies readonly Role[];

/** ortak.iterations: a program term, e.g. "Güz 2026" (Yusuf, 22 Aralık: "dönem" means this). */
export type IterationRow = { id: number; name: string; startsOn: string; endsOn: string };
export type SprintRow = { id: number; name: string; iterationId: number; startsOn: string };
export type TeamRow = { id: number; name: string };
export type PersonRow = { id: string; name: string };
/** A published evaluation period of one squad in one sprint (inventories are not here). */
export type PeriodRow = { id: string; sprintId: number; teamId: number };
export type PeriodTotalRow = { periodId: string; totalScore: number | null; scoredCount: number };
export type OverallScoreRow = { periodId: string; participantId: string; score: number };
/** People whose peer score is below the anonymity threshold (fewer than 3 peers) in the period. */
export type HiddenPeerRow = { periodId: string; participantId: string };

export type GrowthRows = {
  iterations: readonly IterationRow[];
  sprints: readonly SprintRow[];
  teams: readonly TeamRow[];
  people: readonly PersonRow[];
  periods: readonly PeriodRow[];
  periodTotals: readonly PeriodTotalRow[];
  overallScores: readonly OverallScoreRow[];
  hiddenPeers: readonly HiddenPeerRow[];
};

export type GrowthSprint = SprintRow & { iterationName: string; label: string };

export type PersonPeriodScore = OverallScoreRow & { teamId: number; sprintId: number; belowPeerThreshold: boolean };

export type GrowthDataset = {
  /** Terms with at least one published period, oldest first. */
  iterations: readonly IterationRow[];
  /** Every term, for the active-term rule (a term can be active before its first result). */
  allIterations: readonly IterationRow[];
  /** Sprints with at least one published period, oldest first. */
  sprints: readonly GrowthSprint[];
  teams: readonly TeamRow[];
  /** People with at least one overall score, by name. */
  people: readonly PersonRow[];
  periods: readonly PeriodRow[];
  totals: ReadonlyMap<string, PeriodTotalRow>;
  scores: readonly PersonPeriodScore[];
};

const UNKNOWN_TEAM = "Adı bulunamayan ekip";
const UNKNOWN_PERSON = "Katılımcı";

export function compareTr(a: string, b: string): number {
  return a.localeCompare(b, "tr");
}

/** Scores are shown with two decimals; this is the shown value as a number. */
export function toShown(score: number): number {
  return Math.round((score + Number.EPSILON) * 100) / 100;
}

/**
 * Difference of the two SHOWN scores, so "3,54 → 4,50" always reads +0,96. A missing score gives
 * null; it is never treated as zero.
 */
export function shownDelta(first: number | null, second: number | null): number | null {
  if (first === null || second === null) return null;
  return toShown(toShown(second) - toShown(first));
}

export function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Σ total ÷ Σ count over the periods; null when no period has a valid score. */
export function periodsAverage(
  periodIds: readonly string[],
  totals: ReadonlyMap<string, PeriodTotalRow>,
): { average: number | null; count: number } {
  let total = 0;
  let count = 0;
  for (const id of periodIds) {
    const row = totals.get(id);
    if (!row || row.totalScore === null || row.scoredCount === 0) continue;
    total += row.totalScore;
    count += row.scoredCount;
  }
  return { average: count === 0 ? null : total / count, count };
}

function byDate<T extends { startsOn: string; id: number }>(a: T, b: T): number {
  return a.startsOn === b.startsOn ? a.id - b.id : a.startsOn < b.startsOn ? -1 : 1;
}

/** Joins the rows and orders terms and sprints by start date (never by name: "SPR-10" < "SPR-2"). */
export function buildGrowthDataset(rows: GrowthRows): GrowthDataset {
  const iterationById = new Map(rows.iterations.map((row) => [row.id, row]));
  const sprintIds = new Set(rows.periods.map((period) => period.sprintId));
  const iterationOrder = new Map([...rows.iterations].sort(byDate).map((row, index) => [row.id, index]));

  const sprints = rows.sprints
    .filter((sprint) => sprintIds.has(sprint.id) && iterationById.has(sprint.iterationId))
    .sort(
      (a, b) =>
        (iterationOrder.get(a.iterationId) ?? 0) - (iterationOrder.get(b.iterationId) ?? 0) || byDate(a, b),
    )
    .map((sprint) => {
      const iterationName = iterationById.get(sprint.iterationId)?.name ?? "";
      return { ...sprint, iterationName, label: `${iterationName} · ${sprint.name}` };
    });
  const knownSprints = new Set(sprints.map((sprint) => sprint.id));
  const periods = rows.periods.filter((period) => knownSprints.has(period.sprintId));
  const periodById = new Map(periods.map((period) => [period.id, period]));

  const usedIterations = new Set(sprints.map((sprint) => sprint.iterationId));
  const teamNames = new Map(rows.teams.map((team) => [team.id, team.name]));
  const personNames = new Map(rows.people.map((person) => [person.id, person.name]));

  const hidden = new Set(rows.hiddenPeers.map((row) => `${row.periodId}|${row.participantId}`));
  const scores = rows.overallScores.flatMap((row) => {
    const period = periodById.get(row.periodId);
    if (!period || !Number.isFinite(row.score)) return [];
    return [
      {
        ...row,
        teamId: period.teamId,
        sprintId: period.sprintId,
        belowPeerThreshold: hidden.has(`${row.periodId}|${row.participantId}`),
      },
    ];
  });

  return {
    iterations: rows.iterations.filter((row) => usedIterations.has(row.id)).sort(byDate),
    allIterations: [...rows.iterations].sort(byDate),
    sprints,
    teams: [...new Set(periods.map((period) => period.teamId))]
      .map((id) => ({ id, name: teamNames.get(id) ?? UNKNOWN_TEAM }))
      .sort((a, b) => compareTr(a.name, b.name)),
    people: [...new Set(scores.map((row) => row.participantId))]
      .map((id) => ({ id, name: personNames.get(id) || UNKNOWN_PERSON }))
      .sort((a, b) => compareTr(a.name, b.name) || (a.id < b.id ? -1 : 1)),
    periods,
    totals: new Map(rows.periodTotals.map((row) => [row.periodId, row])),
    scores,
  };
}

export type PersonScore = { id: string; name: string; score: number; teamId: number; teamName: string };

/**
 * One score per person over the periods. A person evaluated more than once (two rounds of a sprint,
 * or several sprints of a term) gets the mean. The squad is the one of the latest sprint.
 */
export function peopleScores(dataset: GrowthDataset, periodIds: readonly string[]): PersonScore[] {
  const wanted = new Set(periodIds);
  const sprintOrder = new Map(dataset.sprints.map((sprint, index) => [sprint.id, index]));
  const names = new Map(dataset.people.map((person) => [person.id, person.name]));
  const teamNames = new Map(dataset.teams.map((team) => [team.id, team.name]));
  const groups = new Map<string, { values: number[]; teamId: number; order: number }>();

  for (const row of dataset.scores) {
    if (!wanted.has(row.periodId) || row.belowPeerThreshold) continue;
    const order = sprintOrder.get(row.sprintId) ?? -1;
    const group = groups.get(row.participantId) ?? { values: [], teamId: row.teamId, order };
    group.values.push(row.score);
    if (order > group.order) {
      group.teamId = row.teamId;
      group.order = order;
    }
    groups.set(row.participantId, group);
  }

  return [...groups]
    .map(([id, group]) => ({
      id,
      name: names.get(id) ?? UNKNOWN_PERSON,
      score: mean(group.values) as number,
      teamId: group.teamId,
      teamName: teamNames.get(group.teamId) ?? UNKNOWN_TEAM,
    }))
    .sort((a, b) => compareTr(a.name, b.name) || (a.id < b.id ? -1 : 1));
}

/** The person's overall score per sprint (mean of the rounds), oldest first; sprints without one are left out. */
export function personSprintScores(
  dataset: GrowthDataset,
  participantId: string,
): { sprintId: number; score: number; belowPeerThreshold: boolean }[] {
  return dataset.sprints.flatMap((sprint) => {
    const rows = dataset.scores.filter((row) => row.participantId === participantId && row.sprintId === sprint.id);
    const score = mean(rows.map((row) => row.score));
    return score === null
      ? []
      : [{ sprintId: sprint.id, score, belowPeerThreshold: rows.some((row) => row.belowPeerThreshold) }];
  });
}
