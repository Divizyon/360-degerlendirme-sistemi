// The comparison itself: two sides, their competencies, evaluator types and people. Pure.
import {
  compareTr,
  mean,
  peopleScores,
  periodsAverage,
  personSprintScores,
  shownDelta,
  type GrowthDataset,
} from "./dataset";
import { sidePeriodIds, type ComparisonSide, type Selection } from "./selection";

/** A change smaller than this (in points) counts as "unchanged" in the people summary. */
export const UNCHANGED_LIMIT = 0.1;

/**
 * Evaluator types on the page, in design-rules §7 order. `program_team` has no stored type score
 * (build-period-results.ts), so it comes from the competency rows of that relation.
 */
export const COMPARED_RATER_TYPES = ["self", "teammate", "mentor", "program_team"] as const;
export type ComparedRaterType = (typeof COMPARED_RATER_TYPES)[number];

/** participant_results row without a single evaluator (rater_id null). raterType null: combined score. */
export type CompetencyScoreRow = {
  periodId: string;
  participantId: string;
  competencyId: string;
  raterType: ComparedRaterType | null;
  score: number | null;
  hidden: boolean;
};
/** participant_type_scores row with a type. */
export type TypeScoreRow = {
  periodId: string;
  participantId: string;
  type: Exclude<ComparedRaterType, "program_team">;
  score: number;
};
export type CompetencyName = { id: string; name: string };

export type ComparisonDetailRows = {
  competencyScores: readonly CompetencyScoreRow[];
  typeScores: readonly TypeScoreRow[];
  competencies: readonly CompetencyName[];
};

/** Why a side has no value: nothing was scored, or all of it is below the peer threshold. */
export type MissingReason = "missing" | "hidden";
export type SideValue = { score: number; reason: null } | { score: null; reason: MissingReason };

export type SideSummary = {
  title: string;
  detail: string;
  score: number | null;
  /** People with a valid score; null for a single person. */
  participantCount: number | null;
  /** A single person's score rests on fewer than 3 peers. */
  belowPeerThreshold: boolean;
};

export type CompetencyComparison = { id: string; name: string; first: SideValue; second: SideValue; delta: number | null };
export type TypeComparison = { type: ComparedRaterType; first: SideValue; second: SideValue };

export type ChangeDirection = "up" | "same" | "down";
export type PersonChange = {
  id: string;
  name: string;
  teamName: string;
  from: number;
  to: number;
  delta: number;
  direction: ChangeDirection;
};
export type PeopleComparison = {
  /** People with a score on both sides, biggest increase first. */
  changes: PersonChange[];
  counts: Record<ChangeDirection, number>;
  /** Scores of each side, for the distribution shown when nobody is on both sides. */
  first: { id: string; name: string; score: number }[];
  second: { id: string; name: string; score: number }[];
};

export type JourneyPoint = {
  sprintId: number;
  overall: number | null;
  /** Competency id → score; a hidden or missing one is absent. */
  competencies: Record<string, number>;
};
export type Journey = {
  sprints: { id: number; name: string; iterationName: string }[];
  /** One entry for the same person on both sides, two otherwise. */
  people: { id: string; name: string; points: JourneyPoint[] }[];
};

export type GrowthComparison = {
  selection: Selection;
  first: SideSummary;
  second: SideSummary;
  delta: number | null;
  /** Both sides follow the same subject (same person, same squad), so a delta means progress. */
  sameSubject: boolean;
  /** Both sides are exactly the same choice. */
  identical: boolean;
  /** Comparable competencies first (biggest increase first), then the ones that cannot be compared. */
  competencies: CompetencyComparison[];
  types: TypeComparison[];
  people: PeopleComparison | null;
  journey: Journey | null;
};

const UNKNOWN_COMPETENCY = "Adı bulunamayan yetkinlik";

export function changeDirection(delta: number): ChangeDirection {
  if (Math.abs(delta) < UNCHANGED_LIMIT) return "same";
  return delta > 0 ? "up" : "down";
}

/** Mean of the visible scores. Hidden scores never enter it and are never shown as zero. */
function toSideValue(rows: readonly { score: number | null; hidden: boolean }[]): SideValue {
  const score = mean(rows.flatMap((row) => (row.hidden || row.score === null ? [] : [row.score])));
  if (score !== null) return { score, reason: null };
  return { score: null, reason: rows.some((row) => row.hidden) ? "hidden" : "missing" };
}

function participantOf(side: ComparisonSide): string | null {
  return side.kind === "katilimci" ? side.participantId : null;
}

function rowsOfSide<T extends { periodId: string; participantId: string }>(
  rows: readonly T[],
  side: ComparisonSide,
  periodIds: ReadonlySet<string>,
): T[] {
  const person = participantOf(side);
  return rows.filter((row) => periodIds.has(row.periodId) && (person === null || row.participantId === person));
}

function summarize(side: ComparisonSide, periodIds: readonly string[], dataset: GrowthDataset): SideSummary {
  const sprint = side.kind === "donem" ? undefined : dataset.sprints.find((row) => row.id === side.sprintId);
  if (side.kind === "katilimci") {
    const own = personSprintScores(dataset, side.participantId).find((row) => row.sprintId === side.sprintId);
    return {
      title: dataset.people.find((person) => person.id === side.participantId)?.name ?? "Katılımcı",
      detail: sprint?.label ?? "",
      score: own?.score ?? null,
      participantCount: null,
      belowPeerThreshold: own?.belowPeerThreshold ?? false,
    };
  }
  const base = {
    score: periodsAverage(periodIds, dataset.totals).average,
    participantCount: peopleScores(dataset, periodIds).length,
    belowPeerThreshold: false,
  };
  if (side.kind === "donem") {
    const sprintCount = dataset.sprints.filter((row) => row.iterationId === side.iterationId).length;
    return {
      ...base,
      title: dataset.iterations.find((row) => row.id === side.iterationId)?.name ?? "",
      detail: `${sprintCount} sprint`,
    };
  }
  return {
    ...base,
    title: sprint?.label ?? "",
    detail:
      side.teamId === null ? "Tüm program" : (dataset.teams.find((team) => team.id === side.teamId)?.name ?? ""),
  };
}

function compareCompetencies(
  first: readonly CompetencyScoreRow[],
  second: readonly CompetencyScoreRow[],
  names: ReadonlyMap<string, string>,
): CompetencyComparison[] {
  const combined = (rows: readonly CompetencyScoreRow[]) => rows.filter((row) => row.raterType === null);
  const [a, b] = [combined(first), combined(second)];
  return [...new Set([...a, ...b].map((row) => row.competencyId))]
    .map((id) => {
      const firstValue = toSideValue(a.filter((row) => row.competencyId === id));
      const secondValue = toSideValue(b.filter((row) => row.competencyId === id));
      return {
        id,
        name: names.get(id) ?? UNKNOWN_COMPETENCY,
        first: firstValue,
        second: secondValue,
        delta: shownDelta(firstValue.score, secondValue.score),
      };
    })
    // Neither side has a score: nothing to show.
    .filter((row) => row.first.score !== null || row.second.score !== null)
    .sort((x, y) => (y.delta ?? -Infinity) - (x.delta ?? -Infinity) || compareTr(x.name, y.name));
}

function typeValue(
  type: ComparedRaterType,
  competencyRows: readonly CompetencyScoreRow[],
  typeRows: readonly TypeScoreRow[],
): SideValue {
  const relation = competencyRows.filter((row) => row.raterType === type);
  if (type !== "program_team") {
    // The stored peer score is written even below the threshold; the relation rows carry the flag.
    const hidden = new Set(relation.filter((row) => row.hidden).map((row) => `${row.periodId}|${row.participantId}`));
    return toSideValue(
      typeRows
        .filter((row) => row.type === type)
        .map((row) => ({ score: row.score, hidden: hidden.has(`${row.periodId}|${row.participantId}`) })),
    );
  }
  // Mean per person first, so someone scored on more competencies does not weigh more.
  const perPerson = new Map<string, CompetencyScoreRow[]>();
  for (const row of relation) {
    const key = `${row.periodId}|${row.participantId}`;
    perPerson.set(key, [...(perPerson.get(key) ?? []), row]);
  }
  return toSideValue([...perPerson.values()].map((rows) => ({ score: toSideValue(rows).score, hidden: false })));
}

function comparePeople(dataset: GrowthDataset, firstIds: readonly string[], secondIds: readonly string[]): PeopleComparison {
  const [first, second] = [peopleScores(dataset, firstIds), peopleScores(dataset, secondIds)];
  const before = new Map(first.map((person) => [person.id, person.score]));
  const changes = second
    .flatMap((person) => {
      const from = before.get(person.id);
      const delta = shownDelta(from ?? null, person.score);
      return from === undefined || delta === null
        ? []
        : [
            {
              id: person.id,
              name: person.name,
              teamName: person.teamName,
              from,
              to: person.score,
              delta,
              direction: changeDirection(delta),
            },
          ];
    })
    .sort((a, b) => b.delta - a.delta);
  const count = (direction: ChangeDirection) => changes.filter((change) => change.direction === direction).length;
  const short = (people: typeof first) => people.map(({ id, name, score }) => ({ id, name, score }));
  return {
    changes,
    counts: { up: count("up"), same: count("same"), down: count("down") },
    first: short(first),
    second: short(second),
  };
}

function buildJourney(
  participantIds: readonly string[],
  dataset: GrowthDataset,
  competencyScores: readonly CompetencyScoreRow[],
): Journey {
  const sprintOfPeriod = new Map(dataset.periods.map((period) => [period.id, period.sprintId]));
  return {
    sprints: dataset.sprints.map(({ id, name, iterationName }) => ({ id, name, iterationName })),
    people: participantIds.map((id) => {
      const overall = new Map(personSprintScores(dataset, id).map((row) => [row.sprintId, row.score]));
      const own = competencyScores.filter((row) => row.participantId === id && row.raterType === null);
      return {
        id,
        name: dataset.people.find((person) => person.id === id)?.name ?? "Katılımcı",
        points: dataset.sprints.map((sprint) => {
          const rows = own.filter((row) => sprintOfPeriod.get(row.periodId) === sprint.id);
          const competencies: Record<string, number> = {};
          for (const competencyId of new Set(rows.map((row) => row.competencyId))) {
            const { score } = toSideValue(rows.filter((row) => row.competencyId === competencyId));
            if (score !== null) competencies[competencyId] = score;
          }
          return { sprintId: sprint.id, overall: overall.get(sprint.id) ?? null, competencies };
        }),
      };
    }),
  };
}

function isSameSubject({ first, second }: Selection): boolean {
  if (first.kind === "katilimci" && second.kind === "katilimci") return first.participantId === second.participantId;
  if (first.kind === "sprint" && second.kind === "sprint") return first.teamId === second.teamId;
  return true;
}

export function buildComparison(
  selection: Selection,
  dataset: GrowthDataset,
  rows: ComparisonDetailRows,
): GrowthComparison {
  const firstIds = sidePeriodIds(selection.first, dataset);
  const secondIds = sidePeriodIds(selection.second, dataset);
  const [firstSet, secondSet] = [new Set(firstIds), new Set(secondIds)];
  const firstRows = rowsOfSide(rows.competencyScores, selection.first, firstSet);
  const secondRows = rowsOfSide(rows.competencyScores, selection.second, secondSet);
  const firstTypes = rowsOfSide(rows.typeScores, selection.first, firstSet);
  const secondTypes = rowsOfSide(rows.typeScores, selection.second, secondSet);

  const first = summarize(selection.first, firstIds, dataset);
  const second = summarize(selection.second, secondIds, dataset);
  const people = [participantOf(selection.first), participantOf(selection.second)].filter((id) => id !== null);

  return {
    selection,
    first,
    second,
    delta: shownDelta(first.score, second.score),
    sameSubject: isSameSubject(selection),
    identical: JSON.stringify(selection.first) === JSON.stringify(selection.second),
    competencies: compareCompetencies(firstRows, secondRows, new Map(rows.competencies.map((row) => [row.id, row.name]))),
    types: COMPARED_RATER_TYPES.map((type) => ({
      type,
      first: typeValue(type, firstRows, firstTypes),
      second: typeValue(type, secondRows, secondTypes),
    })),
    people: people.length > 0 ? null : comparePeople(dataset, firstIds, secondIds),
    journey: people.length > 0 ? buildJourney([...new Set(people)], dataset, rows.competencyScores) : null,
  };
}
