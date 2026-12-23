// Mentorun "Genel bakış" sayfasının saf hesapları (Efe, 23 Ara: program ekibinin Genel bakış'ını taklit eden
// mentor sayfası). Veri yalnız mevcut okuyuculardan gelir (ekip sonuçları, envanter gelişimi, görevler,
// bildirimler); burada yeni sorgu yok, yalnız birleştirme.
import type { MentorTeamResultsPageData } from "@/features/mentor-team-results/load-mentor-team-results";
import type { MentorMemberRow } from "@/features/mentor-team-results/member-rows";
import type { TeamProgress } from "@/features/mentor-inventory-progress/inventory-progress";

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
  periods: readonly { id: string }[],
  selectedId: string,
): string[] {
  const start = periods.findIndex((period) => period.id === selectedId);
  if (start < 0) return [];
  return periods
    .slice(start, start + TREND_PERIODS)
    .map((period) => period.id)
    .reverse();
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
