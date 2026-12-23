// Landing page of the growth comparison: how each squad moved, and who improved most in the active term.
import { periodsAverage, peopleScores, shownDelta, type GrowthDataset, type IterationRow } from "./dataset";

export const TOP_RISER_COUNT = 5;

export type SprintPoint = { sprintId: number; label: string; average: number };
export type TeamStatus = {
  teamId: number;
  name: string;
  /** People with a valid score in the squad's last sprint. */
  participantCount: number;
  /** The squad's published sprints with a score, oldest first; never empty. */
  points: SprintPoint[];
  latest: SprintPoint;
  previous: SprintPoint | null;
  delta: number | null;
  /** 1 = highest last sprint score; squads with the same shown score share a rank. */
  rank: number;
  /** Places gained (+) or lost (−) since the previous sprint, among the squads that have one; null without one. */
  rankChange: number | null;
};

export type Riser = { rank: number; id: string; name: string; teamName: string; from: number; to: number; delta: number };
export type RiserList = { fromSprintId: number; toSprintId: number; fromName: string; toName: string; people: Riser[] };

export type GrowthHome = {
  teams: TeamStatus[];
  activeIteration: { id: number; name: string } | null;
  /** First vs last sprint of the active term; null when it has fewer than two scored sprints. */
  sinceTermStart: RiserList | null;
  /** The last two sprints of the active term. */
  lastSprint: RiserList | null;
};

const ISTANBUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });

/** Calendar day in Türkiye, YYYY-MM-DD: the format of the date columns. */
export function istanbulDay(now: Date): string {
  return ISTANBUL_DAY.format(now);
}

/**
 * The term we are in today, even when it has no result yet. Between terms: the latest term with
 * results. When terms overlap, the one that started last wins.
 */
export function findActiveIteration(dataset: GrowthDataset, now: Date): IterationRow | null {
  const today = istanbulDay(now);
  return (
    dataset.allIterations.findLast((row) => row.startsOn <= today && today <= row.endsOn) ??
    dataset.iterations.at(-1) ??
    null
  );
}

/**
 * Rank of each value, highest first: 1, 2, 2, 4. Compared as shown (two decimals), so two squads that
 * both read "3,50" share a rank.
 */
export function ranksOf(values: readonly number[]): number[] {
  const shown = values.map((value) => Math.round(value * 100));
  return shown.map((value) => 1 + shown.filter((other) => other > value).length);
}

/** Orders the squads by their last sprint score and adds the rank and its change. */
function rankTeams(teams: readonly Omit<TeamStatus, "rank" | "rankChange">[]): TeamStatus[] {
  const ranks = ranksOf(teams.map((team) => team.latest.average));
  // A squad's first result must not look like the others losing a place: compare only squads with both sprints.
  const compared = teams.flatMap((team) => (team.previous ? [{ id: team.teamId, now: team.latest.average, before: team.previous.average }] : []));
  const now = ranksOf(compared.map((team) => team.now));
  const before = ranksOf(compared.map((team) => team.before));
  const change = new Map(compared.map((team, index) => [team.id, before[index] - now[index]]));
  // dataset.teams is ordered by name and sort is stable, so ties stay alphabetical.
  return teams
    .map((team, index) => ({ ...team, rank: ranks[index], rankChange: change.get(team.teamId) ?? null }))
    .sort((a, b) => a.rank - b.rank);
}

function teamStatuses(dataset: GrowthDataset): Omit<TeamStatus, "rank" | "rankChange">[] {
  return dataset.teams.flatMap((team) => {
    const points = dataset.sprints.flatMap((sprint) => {
      const ids = dataset.periods
        .filter((period) => period.teamId === team.id && period.sprintId === sprint.id)
        .map((period) => period.id);
      const { average } = periodsAverage(ids, dataset.totals);
      return average === null ? [] : [{ sprintId: sprint.id, label: sprint.label, average, ids }];
    });
    const latest = points.at(-1);
    if (!latest) return [];
    const previous = points.at(-2) ?? null;
    const strip = ({ sprintId, label, average }: SprintPoint): SprintPoint => ({ sprintId, label, average });
    return [
      {
        teamId: team.id,
        name: team.name,
        participantCount: peopleScores(dataset, latest.ids).length,
        points: points.map(strip),
        latest: strip(latest),
        previous: previous && strip(previous),
        delta: shownDelta(previous?.average ?? null, latest.average),
      },
    ];
  });
}

function risers(dataset: GrowthDataset, fromSprintId: number, toSprintId: number): RiserList {
  const inSprint = (sprintId: number) =>
    peopleScores(
      dataset,
      dataset.periods.filter((period) => period.sprintId === sprintId).map((period) => period.id),
    );
  const before = new Map(inSprint(fromSprintId).map((person) => [person.id, person.score]));
  const people = inSprint(toSprintId).flatMap((person) => {
    const from = before.get(person.id);
    const delta = shownDelta(from ?? null, person.score);
    return from === undefined || delta === null || delta <= 0
      ? []
      : [{ id: person.id, name: person.name, teamName: person.teamName, from, to: person.score, delta }];
  });
  // peopleScores is ordered by name and sort is stable, so ties stay alphabetical.
  const top = people.sort((a, b) => b.delta - a.delta).slice(0, TOP_RISER_COUNT);
  const ranks = ranksOf(top.map((person) => person.delta));
  const name = (id: number) => dataset.sprints.find((sprint) => sprint.id === id)?.name ?? "";
  return {
    fromSprintId,
    toSprintId,
    fromName: name(fromSprintId),
    toName: name(toSprintId),
    people: top.map((person, index) => ({ rank: ranks[index], ...person })),
  };
}

export function buildGrowthHome(dataset: GrowthDataset, now: Date): GrowthHome {
  const active = findActiveIteration(dataset, now);
  const scored = dataset.sprints.filter(
    (sprint) =>
      sprint.iterationId === active?.id &&
      dataset.scores.some((row) => row.sprintId === sprint.id),
  );
  const [start, end, beforeEnd] = [scored.at(0), scored.at(-1), scored.at(-2)];
  return {
    teams: rankTeams(teamStatuses(dataset)),
    activeIteration: active && { id: active.id, name: active.name },
    sinceTermStart: start && end && start.id !== end.id ? risers(dataset, start.id, end.id) : null,
    lastSprint: beforeEnd && end ? risers(dataset, beforeEnd.id, end.id) : null,
  };
}
