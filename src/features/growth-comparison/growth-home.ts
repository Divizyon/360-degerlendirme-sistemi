// Landing page of the growth comparison: how each squad moved, and who improved most in the active term.
import { mean, periodsAverage, peopleScores, shownDelta, type GrowthDataset, type IterationRow } from "./dataset";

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
};

export type Riser = { id: string; name: string; teamName: string; from: number; to: number; delta: number };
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

function teamStatuses(dataset: GrowthDataset): TeamStatus[] {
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
  const name = (id: number) => dataset.sprints.find((sprint) => sprint.id === id)?.name ?? "";
  return {
    fromSprintId,
    toSprintId,
    fromName: name(fromSprintId),
    toName: name(toSprintId),
    // peopleScores is ordered by name and sort is stable, so ties stay alphabetical.
    people: people.sort((a, b) => b.delta - a.delta).slice(0, TOP_RISER_COUNT),
  };
}

export function buildGrowthHome(dataset: GrowthDataset, now: Date): GrowthHome {
  const active = findActiveIteration(dataset, now);
  const scored = dataset.sprints.filter(
    (sprint) =>
      sprint.iterationId === active?.id &&
      mean(
        dataset.scores.filter((row) => row.sprintId === sprint.id && !row.belowPeerThreshold).map((row) => row.score),
      ) !== null,
  );
  const [start, end, beforeEnd] = [scored.at(0), scored.at(-1), scored.at(-2)];
  return {
    teams: teamStatuses(dataset),
    activeIteration: active && { id: active.id, name: active.name },
    sinceTermStart: start && end && start.id !== end.id ? risers(dataset, start.id, end.id) : null,
    lastSprint: beforeEnd && end ? risers(dataset, beforeEnd.id, end.id) : null,
  };
}
