// The mentor's scores over the periods of one iteration and team ("Sonuçlarım", Efe 23 Ara). Pure: no database, no React.
// Only averages: a member's own score never reaches this file (anonymity, AGENTS.md §6).
import { compactPeriodLabels } from "@/features/results/period-axis-labels";

export type MentorJourneyPoint = {
  periodId: string;
  label: string;
  overall: number | null;
  /** Competency id → average in this period; a competency that was not asked is absent. */
  byCompetency: Readonly<Record<string, number | null>>;
  /** Members who evaluated the mentor in this period; null when it could not be read. */
  evaluatorCount: number | null;
};

export type MentorJourney = {
  /** Oldest first. */
  points: MentorJourneyPoint[];
  /** Every competency with a score in some period, by name. */
  competencies: { id: string; name: string }[];
};

export type CompetencyAverage = { name: string; score: number };

export type MentorJourneySummary = {
  /** Plain mean of the periods' overall scores; null without any. */
  average: number | null;
  highest: CompetencyAverage | null;
  /** Null when there is only one competency: it would be the highest again. */
  lowest: CompetencyAverage | null;
  /** Periods with an overall score. */
  scoredCount: number;
  /** Sum over those periods; null when one of them could not be read. */
  evaluationCount: number | null;
};

export const OVERALL_METRIC = "genel";

/**
 * Chart labels with the sprint only: "Bahar S1 sonu" and "Program İzleme S1 sonu" are both "S1 sonu"; the full
 * title is the label's tooltip. A title without a sprint keeps its compact name.
 */
export function shortSprintLabels(titles: readonly string[]): string[] {
  return compactPeriodLabels(titles).map((label) => /\bS\d.*$/.exec(label)?.[0] ?? label);
}

const mean = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);
const known = (values: readonly (number | null | undefined)[]) => values.filter((value): value is number => typeof value === "number");

export function summarizeJourney({ points, competencies }: MentorJourney): MentorJourneySummary {
  const scored = points.filter((point) => point.overall !== null);
  const averages = competencies
    .flatMap(({ id, name }) => {
      const score = mean(known(points.map((point) => point.byCompetency[id])));
      return score === null ? [] : [{ name, score }];
    })
    .sort((a, b) => b.score - a.score);
  const counts = scored.map((point) => point.evaluatorCount);
  return {
    average: mean(known(scored.map((point) => point.overall))),
    highest: averages[0] ?? null,
    lowest: averages.length > 1 ? averages[averages.length - 1]! : null,
    scoredCount: scored.length,
    evaluationCount: scored.length === 0 || counts.includes(null) ? null : known(counts).reduce((sum, count) => sum + count, 0),
  };
}

/** One value per point for the chosen "Puan": the overall score or a competency. */
export function metricValues(journey: MentorJourney, metric: string): (number | null)[] {
  return journey.points.map((point) => (metric === OVERALL_METRIC ? point.overall : (point.byCompetency[metric] ?? null)));
}

/** Difference as shown, from the one-decimal values: 3,9 → 4,1 is +0,2. */
export function shownDifference(from: number, to: number): number {
  return Math.round((Math.round(to * 10) - Math.round(from * 10))) / 10;
}

/** Last minus first period with a score; null with fewer than two. */
export function totalChange(values: readonly (number | null)[]): number | null {
  const scores = known(values);
  return scores.length < 2 ? null : shownDifference(scores[0]!, scores[scores.length - 1]!);
}
