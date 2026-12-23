// The participant's scores across their published periods, in one shape for "Sonuçlarım" and
// "Karşılaştırma". Pure: no React or database imports; the inputs are already checked and stripped of
// identities by load-my-results.ts and my-period-scores.ts.
import { RELATIONS, type Relation } from "./calculate-results";
import { roundedDifference } from "./compare-my-periods";
import type { MyPeriodResultView } from "./load-my-results";
import { buildCompetencyChartData } from "./my-competency-chart-data";
import type { MyOverallScore, MyTypeScore } from "./my-period-scores";
import type { SelfGapLabel } from "./self-gap";
import type { WeightBreakdown } from "./weight-breakdown-rows";

/** At most this many periods in the charts and the table (newest ones). */
export const MAX_JOURNEY_PERIODS = 8;

export type RelationScores = Record<Relation, number | null>;

export type JourneyCompetency = {
  id: string;
  name: string;
  /** Weighted average of the relations that scored it; null without a peer or mentor score. */
  overall: number | null;
  /** Peers and mentors together (the self-gap rule's comparison score). */
  others: number | null;
  scores: RelationScores;
  selfGapLabel: SelfGapLabel | null;
};

export type JourneyPeriod = {
  id: string;
  title: string;
  /** Null when hidden, not computed or not loaded; never 0. */
  overall: number | null;
  others: number | null;
  /** Score per relation over the whole period. */
  scores: RelationScores;
  /** Percent per relation that counts for the overall score; null when not known in full. */
  weights: RelationWeight[] | null;
  competencies: JourneyCompetency[];
};

export type RelationWeight = { relation: Relation; weight: number };

export type PeriodScoreSummary = {
  overall: MyOverallScore;
  typeScores: readonly MyTypeScore[];
  weightBreakdown: WeightBreakdown | null;
};

/** "overall" or a competency id. */
export type JourneyMetric = string;
export const OVERALL_METRIC: JourneyMetric = "overall";

const isRelation = (value: string): value is Relation => (RELATIONS as readonly string[]).includes(value);

/**
 * Weights of the four relations. A period may also give weight to a type without competency scores
 * (technical, inventory); those are left out here and the rest keeps its proportions.
 */
export function relationWeights(breakdown: WeightBreakdown | null): RelationWeight[] | null {
  const weights = (breakdown?.rows ?? []).flatMap((row) =>
    row.kind === "included" && isRelation(row.type) ? [{ relation: row.type, weight: row.weight }] : [],
  );
  return weights.length > 0 ? weights : null;
}

function weightedAverage(items: readonly { score: number; weight: number }[]): number | null {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  return total > 0 ? items.reduce((sum, item) => sum + item.score * item.weight, 0) / total : null;
}

/**
 * One score per competency. Not every relation is asked about every competency, so (as in self-gap.ts)
 * the relations with a score are averaged by their own weights. Only a self score gives no overall.
 */
export function competencyOverall(scores: RelationScores, weights: readonly RelationWeight[] | null): number | null {
  if (othersScore(scores, weights) === null) return null;
  return weightedAverage(
    (weights ?? []).flatMap(({ relation, weight }) => {
      const score = scores[relation];
      return score === null ? [] : [{ score, weight }];
    }),
  );
}

/** Peers and mentors by the period's weights; with only one of them, that one (self-gap.ts rule). */
export function othersScore(scores: RelationScores, weights: readonly RelationWeight[] | null): number | null {
  return weightedAverage(
    (weights ?? []).flatMap(({ relation, weight }) => {
      const score = scores[relation];
      return (relation === "teammate" || relation === "mentor") && score !== null ? [{ score, weight }] : [];
    }),
  );
}

function average(values: readonly (number | null)[]): number | null {
  const scored = values.filter((value) => value !== null);
  return scored.length > 0 ? scored.reduce((sum, value) => sum + value, 0) / scored.length : null;
}

export function buildJourneyPeriod(view: MyPeriodResultView, summary: PeriodScoreSummary | null): JourneyPeriod {
  const weights = relationWeights(summary?.weightBreakdown ?? null);
  const labels = new Map(view.competencies.map((item) => [item.id, item.selfGapLabel ?? null]));
  const competencies = buildCompetencyChartData(view).map((row) => ({
    id: row.competencyId,
    name: row.name,
    overall: competencyOverall(row.scores, weights),
    others: othersScore(row.scores, weights),
    scores: row.scores,
    selfGapLabel: labels.get(row.competencyId) ?? null,
  }));
  const typeScore = (relation: Relation) => {
    const found = summary?.typeScores.find((item) => item.type === relation);
    return found?.status === "scored" ? found.score : null;
  };
  const scores: RelationScores = {
    self: typeScore("self"),
    teammate: typeScore("teammate"),
    mentor: typeScore("mentor"),
    // Not an evaluation type, so there is no stored period score: the average of its competency scores.
    program_team: average(competencies.map((item) => item.scores.program_team)),
  };
  return {
    id: view.period.id,
    title: view.period.title,
    overall: summary?.overall.status === "scored" ? summary.overall.score : null,
    others: othersScore(scores, weights),
    scores,
    weights,
    competencies,
  };
}

/** False for a competency with only a comment question: it has no score to show. */
export function hasScore(item: Pick<JourneyCompetency, "scores">): boolean {
  return RELATIONS.some((relation) => item.scores[relation] !== null);
}

/** Every scored competency of the periods (oldest first), with its newest name, sorted by name. */
export function journeyCompetencies(periods: readonly JourneyPeriod[]): { id: string; name: string }[] {
  const names = new Map(
    periods.flatMap((period) => period.competencies.filter(hasScore).map((item) => [item.id, item.name] as const)),
  );
  return [...names]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr") || a.id.localeCompare(b.id));
}

/** What a chart shows of one period: the period itself or one of its competencies. */
export function metricOf(
  period: JourneyPeriod,
  metric: JourneyMetric,
): Pick<JourneyPeriod, "overall" | "others" | "scores"> | null {
  return metric === OVERALL_METRIC ? period : (period.competencies.find((item) => item.id === metric) ?? null);
}

/** second − first of the shown one decimal scores; null when one is missing. */
export function scoreChange(first: number | null | undefined, second: number | null | undefined): number | null {
  return first == null || second == null ? null : roundedDifference(first, second);
}

type Scored = Pick<JourneyCompetency, "overall" | "scores">;

/**
 * Change of a competency's overall score. Null when different relations scored it in the two periods:
 * the difference would then come from who answered, not from the person.
 */
export function overallChange(first: Scored | null | undefined, second: Scored | null | undefined): number | null {
  if (!first || !second) return null;
  const counted = (["self", "teammate", "mentor"] as const).every(
    (relation) => (first.scores[relation] === null) === (second.scores[relation] === null),
  );
  return counted ? scoreChange(first.overall, second.overall) : null;
}

export type CompetencyChange = {
  id: string;
  name: string;
  first: number | null;
  second: number | null;
  difference: number | null;
};

/** Competencies of two periods side by side, for the overall score or one relation. */
export function competencyChanges(
  first: JourneyPeriod,
  second: JourneyPeriod,
  relation: Relation | null = null,
): CompetencyChange[] {
  return journeyCompetencies([first, second]).map(({ id, name }) => {
    const [a, b] = [first, second].map((period) => period.competencies.find((item) => item.id === id) ?? null);
    const valueOf = (item: JourneyCompetency | null) =>
      item === null ? null : relation === null ? item.overall : item.scores[relation];
    return {
      id,
      name,
      first: valueOf(a),
      second: valueOf(b),
      difference: relation === null ? overallChange(a, b) : scoreChange(valueOf(a), valueOf(b)),
    };
  });
}

/**
 * Chart labels: the parts every title shares are dropped ("Demo · Ekip A · Sprint 1" → "Sprint 1").
 * Titles that would become equal or empty stay as they are.
 */
export function shortPeriodLabels(titles: readonly string[]): string[] {
  if (titles.length < 2) return [...titles];
  const parts = titles.map((title) => title.split(" · "));
  const short = parts.map((own) =>
    own.filter((part) => !parts.every((other) => other.includes(part))).join(" · "),
  );
  return short.some((label) => label === "") || new Set(short).size < new Set(titles).size ? [...titles] : short;
}

/** Strongest and weakest competencies in the eyes of the others; never the same one in both. */
export function strengthsAndGrowth(period: JourneyPeriod, limit = 2) {
  const ranked = period.competencies
    .flatMap((item) => (item.others === null ? [] : [{ name: item.name, score: item.others }]))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"));
  const count = Math.min(limit, Math.floor(ranked.length / 2));
  return { strengths: ranked.slice(0, count), growth: ranked.slice(ranked.length - count).reverse() };
}
