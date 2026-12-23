// The mentor's scores over all published periods ("Sonuçlarım", Efe 23 Ara). Pure: no database, no React.
// Only averages: a member's own score never reaches this file (anonymity, AGENTS.md §6).
import { compactPeriodLabels } from "@/features/results/period-axis-labels";

export type MentorJourneyPoint = {
  periodId: string;
  label: string;
  iterationId: number | null;
  startsAt: string | null;
  endsAt: string | null;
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

export type JourneyIteration = { key: string; label: string };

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

const iterationKey = (point: MentorJourneyPoint) => String(point.iterationId ?? "none");
const month = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" });

/**
 * The iterations in the journey, newest first. Their names live in `ortak` and are not read here, so an iteration
 * is called by its months: "Ekim 2026 – Ocak 2027".
 */
export function journeyIterations(points: readonly MentorJourneyPoint[]): JourneyIteration[] {
  return [...Map.groupBy(points, iterationKey)]
    .map(([key, own]) => {
      const dates = own.flatMap((point) => [point.startsAt, point.endsAt]).flatMap((value) => (value ? [Date.parse(value)] : []));
      const [from, to] = [Math.min(...dates), Math.max(...dates)];
      const label = dates.length === 0 ? "Diğer dönemler" : [...new Set([month.format(from), month.format(to)])].join(" – ");
      return { key, label, to: dates.length === 0 ? -Infinity : to };
    })
    .sort((a, b) => b.to - a.to)
    .map(({ key, label }) => ({ key, label }));
}

/** Only that iteration's periods and the competencies scored in them. */
export function iterationJourney({ points, competencies }: MentorJourney, key: string): MentorJourney {
  const own = points.filter((point) => iterationKey(point) === key);
  return { points: own, competencies: competencies.filter(({ id }) => own.some((point) => point.byCompetency[id] != null)) };
}

/**
 * The team in each title ("Program İzleme · Sprint 1 ara değerlendirme"), or null for all when the periods are
 * of one team. A mentor of two teams has the same sprint twice; the chart then writes the team under the sprint.
 */
export function teamLabels(titles: readonly string[]): (string | null)[] {
  const teams = titles.map((title) => {
    const parts = title.split(/\s+·\s+/);
    return parts.length > 1 && !/\bsprint\b/i.test(parts[0]!) ? parts[0]!.trim() : null;
  });
  return new Set(teams).size > 1 ? teams : titles.map(() => null);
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
