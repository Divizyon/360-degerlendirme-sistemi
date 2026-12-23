// Mentorun "Genel bakış" sayfasının saf hesapları (Efe, 23 Ara: program ekibinin Genel bakış'ını taklit eden
// mentor sayfası). Veri yalnız mevcut okuyuculardan gelir (ekip sonuçları, envanter gelişimi, görevler,
// bildirimler); burada yeni sorgu yok, yalnız birleştirme.
import type { MentorTeamResultsPageData } from "@/features/mentor-team-results/load-mentor-team-results";
import type { MentorMemberRow } from "@/features/mentor-team-results/member-rows";
import type { TeamProgress } from "@/features/mentor-inventory-progress/inventory-progress";
import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";
import {
  buildTaskPeriods,
  taskName,
} from "@/features/evaluation/participant-tasks";
import { compactPeriodLabels } from "@/features/results/period-axis-labels";

/** How many published team periods the trend chart shows (the selected one and the ones before it). */
export const TREND_PERIODS = 4;

/** One published team period: the team averages and, when read, the members. */
export type TeamSnapshot = {
  periodId: string;
  label: string;
  overall: number | null;
  self: number | null;
  teammate: number | null;
  mentor: number | null;
  members: readonly MentorMemberRow[] | null;
};

export function teamSnapshot(
  data: MentorTeamResultsPageData,
): TeamSnapshot | null {
  if (!data.selectedPeriod || !data.view) return null;
  return {
    periodId: data.selectedPeriod.id,
    label: data.selectedPeriod.label,
    overall: data.view.overall.score,
    self: data.view.byType.self.score,
    teammate: data.view.byType.teammate.score,
    mentor: data.view.byType.mentor.score,
    members: data.members ?? null,
  };
}

/**
 * The selected period and the ones before it, oldest first, for the trend chart. `periods` is newest
 * first (as the loader gives it); at most TREND_PERIODS ids.
 */
export function trendPeriodIds(
  periods: readonly { id: string; teamId?: number | null }[],
  selectedId: string,
): string[] {
  const selected = periods.find((period) => period.id === selectedId);
  if (!selected) return [];
  // Only the selected period's team (Efe, 23 Ara): two teams' sprints on one line mixed up the axis.
  const sameTeam = periods.filter(
    (period) => (period.teamId ?? null) === (selected.teamId ?? null),
  );
  const start = sameTeam.indexOf(selected);
  return sameTeam
    .slice(start, start + TREND_PERIODS)
    .map((period) => period.id)
    .reverse();
}

/** The mentor's teams, in the order of their newest period; each opens that team's newest period. */
export function teamOptions(
  periods: readonly {
    id: string;
    teamId?: number | null;
    teamName?: string | null;
  }[],
): { teamId: number | null; name: string; newestPeriodId: string }[] {
  const teams: {
    teamId: number | null;
    name: string;
    newestPeriodId: string;
  }[] = [];
  for (const period of periods) {
    const teamId = period.teamId ?? null;
    if (teams.some((team) => team.teamId === teamId)) continue;
    teams.push({
      teamId,
      name: period.teamName ?? "Ekip",
      newestPeriodId: period.id,
    });
  }
  return teams;
}

/**
 * Change of a score against the period before, rounded to one decimal as it is shown; null when one of them has
 * no score. Rounded before the arrow is chosen, so -0,04 is "0,0" without a down arrow (Delta draws the sign).
 */
export function scoreChange(
  current: number | null,
  previous: number | null | undefined,
): number | null {
  if (current === null || previous === null || previous === undefined)
    return null;
  const change = Math.round((current - previous) * 10) / 10;
  return change === 0 ? 0 : change;
}

/** Each member's change of the overall score against the previous period (matched by id). */
export function memberChanges(
  current: readonly MentorMemberRow[],
  previous: readonly MentorMemberRow[] | null,
): Map<string, number | null> {
  const before = new Map(
    (previous ?? []).map((member) => [member.id, member.overall]),
  );
  return new Map(
    current.map((member) => [
      member.id,
      scoreChange(member.overall, before.get(member.id)),
    ]),
  );
}

/** Summary of the newest published inventory comparison of the mentor's team. */
export type InventorySummary = {
  label: string;
  teamAverageGap: number | null;
  comparedMemberCount: number;
  memberCount: number;
  /** Section(s) with the highest average change. */
  bestSections: string[];
};

export function inventorySummary(
  label: string | null,
  progress: TeamProgress | null,
): InventorySummary | null {
  if (!label || !progress) return null;
  return {
    label,
    teamAverageGap: progress.teamAverageGap,
    comparedMemberCount: progress.comparedMemberCount,
    memberCount: progress.members.length,
    bestSections: progress.bestSections.map((section) => section.section),
  };
}

/** One sprint on the "Ekibin nasıl gidiyor?" chart. */
export type TeamTrendPoint = {
  periodId: string;
  label: string;
  fullLabel: string;
  score: number;
};

/** "Ekibin nasıl gidiyor?" (Efe, 23 Ara): the team average over the sprints and who moved most. */
export type TeamTrend = {
  /** Sprints with a team average, oldest first. */
  points: TeamTrendPoint[];
  /** Change between each sprint and the one before it (points.length - 1 items). */
  steps: number[];
  /** Change of the last sprint against the one before; null with one sprint. */
  lastChange: number | null;
  /** How many sprints in a row the average has been rising, counting the last one (0 when it did not rise). */
  risingSprints: number;
  /** Last sprint against the first one; null with fewer than two sprints. */
  total: number | null;
  /** Members whose overall score rose most between the first and the last sprint, highest first. */
  improvers: { id: string; name: string; change: number }[];
  /** Short label of the sprint the improvers are measured from. */
  improversSince: string | null;
};

export const TOP_IMPROVERS = 3;

export function teamTrend(
  trend: readonly TeamSnapshot[],
  limit = TOP_IMPROVERS,
): TeamTrend {
  const labels = compactPeriodLabels(trend.map((snapshot) => snapshot.label));
  const scored = trend.flatMap((snapshot, index) =>
    snapshot.overall === null
      ? []
      : [{ snapshot, label: labels[index] ?? snapshot.label }],
  );
  const points = scored.map(({ snapshot, label }) => ({
    periodId: snapshot.periodId,
    label,
    fullLabel: snapshot.label,
    score: snapshot.overall as number,
  }));
  const steps = points
    .slice(1)
    .map(
      (point, index) =>
        scoreChange(point.score, points[index]!.score) as number,
    );

  let rises = 0;
  for (
    let index = steps.length - 1;
    index >= 0 && steps[index]! > 0;
    index -= 1
  )
    rises += 1;

  const first = scored.find(({ snapshot }) => snapshot.members !== null);
  const last = trend.at(-1);
  const improvers =
    first && last?.members && first.snapshot.periodId !== last.periodId
      ? [...memberChanges(last.members, first.snapshot.members)]
          .flatMap(([id, change]) => {
            const member = last.members!.find((row) => row.id === id);
            return change !== null && change > 0 && member
              ? [{ id, name: member.name, change }]
              : [];
          })
          .sort(
            (a, b) => b.change - a.change || a.name.localeCompare(b.name, "tr"),
          )
          .slice(0, limit)
      : [];

  return {
    points,
    steps,
    lastChange: steps.at(-1) ?? null,
    risingSprints: rises > 0 ? rises + 1 : 0,
    total:
      points.length >= 2
        ? scoreChange(points.at(-1)!.score, points[0]!.score)
        : null,
    improvers,
    improversSince: improvers.length > 0 && first ? first.label : null,
  };
}

/** A form the mentor can still fill, on the "Sıradaki formların" card. */
export type NextForm = {
  id: string;
  name: string;
  relation: AssignedEvaluationItem["relation"];
  status: "assigned" | "draft";
  statusLabel: string;
  /** Answered / total questions of a started form; null when not started or unknown. */
  progress: { answered: number; total: number } | null;
};

export const NEXT_FORMS = 3;

/**
 * The first forms still to fill in the open periods (Efe, 23 Ara: in place of the "Kapanışa kalan" card), in the
 * order of Değerlendirmelerim (the period that closes first); started ones first, as they are nearly done.
 */
export function nextForms(
  items: readonly AssignedEvaluationItem[],
  limit = NEXT_FORMS,
): { forms: NextForm[]; more: number } {
  const open = buildTaskPeriods(items)
    .filter((period) => period.isOpen)
    .flatMap((period) => period.items)
    .filter((item) => item.status === "assigned" || item.status === "draft");
  const ordered = [
    ...open.filter((item) => item.status === "draft"),
    ...open.filter((item) => item.status === "assigned"),
  ];
  return {
    forms: ordered.slice(0, limit).map((item) => ({
      id: item.id,
      name: taskName(item),
      relation: item.relation,
      status: item.status as NextForm["status"],
      statusLabel: item.statusLabel,
      progress:
        item.status === "draft" && item.progress && item.progress.total > 0
          ? { answered: item.progress.answered, total: item.progress.total }
          : null,
    })),
    more: Math.max(0, ordered.length - limit),
  };
}
